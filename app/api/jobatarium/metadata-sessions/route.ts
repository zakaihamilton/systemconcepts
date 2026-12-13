import "server-only";

import { createHash } from "node:crypto";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { roleAuth } from "@util/auth/roles";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JOBATARIUM_JOBS_URL = "https://jobatarium.vercel.app/api/jobs";
const JOBATARIUM_HANDLER = "screens.session-metadata.process";
const MAX_SESSIONS = 100;
const MAX_KEY_LENGTH = 512;
const SUBMIT_CONCURRENCY = 5;

type MetadataSubmission = {
	group: string;
	year: string;
	sessionId: string;
	sourceKey: string;
	transcriptKey?: string;
	tags: string[];
};

function normalizeKey(value: unknown, year: string) {
	if (
		typeof value !== "string" ||
		value.length > MAX_KEY_LENGTH ||
		value.startsWith("/") ||
		value.includes("\\")
	) {
		return null;
	}
	const segments = value.split("/");
	if (
		segments.length !== 3 ||
		segments.some(
			(segment) =>
				!segment ||
				segment === "." ||
				segment === ".." ||
				segment.length > 180 ||
				/[\u0000-\u001f\u007f]/.test(segment),
		) ||
		segments[1] !== year ||
		!/\.(?:m4a|mp4|txt|vtt)$/i.test(segments[2])
	) {
		return null;
	}
	return segments.join("/");
}

function parseSubmission(value: unknown): MetadataSubmission | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const item = value as Record<string, unknown>;
	const group = typeof item.group === "string" ? item.group.trim() : "";
	const year = typeof item.year === "string" ? item.year.trim() : "";
	const sessionId =
		typeof item.sessionId === "string" ? item.sessionId.trim() : "";
	const sessionIdMatch =
		/^([0-9]{4})-[0-9]{2}-[0-9]{2} [^/\\\u0000-\u001f\u007f]{1,180}$/.exec(
			sessionId,
		);
	if (
		!group ||
		group.length > 180 ||
		!/^[^./\\][^/\\]*$/.test(group) ||
		group.includes("..") ||
		!/^[0-9]{4}$/.test(year) ||
		!sessionIdMatch ||
		sessionIdMatch[1] !== year
	) {
		return null;
	}
	const sourceKey = normalizeKey(item.sourceKey, year);
	const transcriptKey = item.transcriptKey
		? normalizeKey(item.transcriptKey, year)
		: null;
	const validTags =
		item.tags === undefined ||
		(Array.isArray(item.tags) &&
			item.tags.length <= 100 &&
			item.tags.every((tag) => typeof tag === "string" && tag.length <= 100));
	if (
		!sourceKey ||
		!sourceKey.startsWith(`${group}/${year}/`) ||
		(item.transcriptKey &&
			(!transcriptKey ||
				!transcriptKey.startsWith(`${group}/${year}/`) ||
				!/\.(?:txt|vtt)$/i.test(transcriptKey))) ||
		!/\.(?:m4a|mp4|txt|vtt)$/i.test(sourceKey) ||
		!validTags
	) {
		return null;
	}
	return {
		group,
		year,
		sessionId,
		sourceKey,
		...(transcriptKey && { transcriptKey }),
		tags: Array.isArray(item.tags) ? (item.tags.slice(0, 100) as string[]) : [],
	};
}

export async function POST(request: any) {
	try {
		assertSameOrigin(request);
	} catch {
		return NextResponse.json(
			{ error: "Invalid request origin." },
			{ status: 403 },
		);
	}

	let requesterId = "";
	try {
		const user = await getSessionUser(request);
		if (!roleAuth(user.role, "admin")) throw "ACCESS_DENIED";
		requesterId = String(user.id || "");
		if (!requesterId) throw new Error("Missing user id.");
	} catch (error) {
		return NextResponse.json(
			{ error: "Sign in to submit sessions." },
			{ status: getAuthErrorStatus(error) },
		);
	}

	let body: any;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}
	if (
		!body ||
		typeof body !== "object" ||
		Array.isArray(body) ||
		!Array.isArray(body.sessions) ||
		body.sessions.length === 0 ||
		body.sessions.length > MAX_SESSIONS
	) {
		return NextResponse.json(
			{ error: `Provide 1 to ${MAX_SESSIONS} sessions.` },
			{ status: 400 },
		);
	}

	const organizationId = process.env.JOBATARIUM_ORGANIZATION_ID?.trim();
	const producerToken = process.env.JOBATARIUM_PRODUCER_TOKEN?.trim();
	if (
		!organizationId ||
		!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
			organizationId,
		) ||
		!producerToken
	) {
		return NextResponse.json(
			{ error: "Jobatarium submission is not configured." },
			{ status: 503 },
		);
	}

	const results: Array<{
		sourceKey: string;
		sessionId: string;
		queued: boolean;
		error?: string;
	}> = [];
	const submissions = new Map<string, MetadataSubmission>();
	for (const candidate of body.sessions as unknown[]) {
		const submission = parseSubmission(candidate);
		if (!submission) {
			results.push({
				sourceKey:
					candidate &&
					typeof candidate === "object" &&
					typeof (candidate as any).sourceKey === "string"
						? (candidate as any).sourceKey
						: "",
				sessionId:
					candidate &&
					typeof candidate === "object" &&
					typeof (candidate as any).sessionId === "string"
						? (candidate as any).sessionId
						: "",
				queued: false,
				error: "Invalid session metadata submission.",
			});
			continue;
		}
		if (submissions.has(submission.sourceKey)) continue;
		submissions.set(submission.sourceKey, submission);
		results.push({
			sourceKey: submission.sourceKey,
			sessionId: submission.sessionId,
			queued: false,
		});
	}

	const sourceKeys = [...submissions.keys()];
	let nextIndex = 0;
	async function submitNext() {
		while (nextIndex < sourceKeys.length) {
			const sourceKey = sourceKeys[nextIndex++];
			const submission = submissions.get(sourceKey);
			const result = results.find((item) => item.sourceKey === sourceKey);
			if (!submission || !result) continue;
			const idempotencyKey =
				"systemconcepts:metadata:" +
				createHash("sha256").update(sourceKey).digest("hex");
			try {
				const response = await fetch(JOBATARIUM_JOBS_URL, {
					method: "POST",
					headers: {
						authorization: `Bearer ${producerToken}`,
						"content-type": "application/json",
						"idempotency-key": idempotencyKey,
					},
					body: JSON.stringify({
						organizationId,
						handler: JOBATARIUM_HANDLER,
						payload: {
							arguments: {
								sourceKey: submission.sourceKey,
								transcriptKey: submission.transcriptKey,
								sessionId: submission.sessionId,
								group: submission.group,
								year: submission.year,
								existingTags: submission.tags,
								targetLanguage: "English",
							},
							systemConcepts: {
								sessionId: submission.sessionId,
								group: submission.group,
								requesterId,
								completionTarget: "systemconcepts",
								completionKind: "metadata",
							},
						},
					}),
					cache: "no-store",
					redirect: "error",
					signal: AbortSignal.timeout(15_000),
				});
				if (response.ok) {
					result.queued = true;
				} else {
					const detail = await response.text().catch(() => "");
					result.error =
						`Jobatarium rejected the job (HTTP ${response.status}): ${detail || response.statusText}`.slice(
							0,
							500,
						);
				}
			} catch (error) {
				result.error =
					`Could not reach Jobatarium: ${error instanceof Error ? error.message : "Network request failed."}`.slice(
						0,
						500,
					);
			}
		}
	}
	await Promise.all(
		Array.from(
			{ length: Math.min(SUBMIT_CONCURRENCY, sourceKeys.length) },
			() => submitNext(),
		),
	);
	return NextResponse.json({
		queued: results.filter((result) => result.queued).length,
		failed: results.filter((result) => !result.queued).length,
		results,
	});
}
