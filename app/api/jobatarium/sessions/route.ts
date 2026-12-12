import "server-only";

import { createHash } from "node:crypto";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JOBATARIUM_JOBS_URL = "https://jobatarium.vercel.app/api/jobs";
const JOBATARIUM_HANDLER = "screens.transcriber.process";
const MAX_SOURCE_KEYS = 500;
const MAX_SOURCE_KEY_LENGTH = 512;
const SUBMIT_CONCURRENCY = 5;

type SessionSubmission = { sourceKey: string; sessionId: string };

function normalizeSourceKey(value: unknown) {
	if (
		typeof value !== "string" ||
		value.length === 0 ||
		value.length > MAX_SOURCE_KEY_LENGTH ||
		value.startsWith("/") ||
		value.includes("\\")
	) {
		return null;
	}

	const segments = value.split("/");
	if (
		segments.length < 3 ||
		segments.length > 10 ||
		segments.some(
			(segment) =>
				!segment ||
				segment === "." ||
				segment === ".." ||
				segment.length > 180 ||
				/[\u0000-\u001f\u007f]/.test(segment),
		) ||
		!/^\d{4}$/.test(segments[segments.length - 2] ?? "") ||
		!/\.m4a$/i.test(segments[segments.length - 1] ?? "")
	) {
		return null;
	}

	return segments.join("/");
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
		body.sessions.length > MAX_SOURCE_KEYS
	) {
		return NextResponse.json(
			{ error: "Provide 1 to " + MAX_SOURCE_KEYS + " sessions." },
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

	const submittedSessions: unknown[] = body.sessions;
	const submissions = new Map<string, SessionSubmission>();
	const results: Array<{
		sourceKey: string;
		sessionId: string;
		queued: boolean;
		error?: string;
	}> = [];
	for (const candidate of submittedSessions) {
		if (
			!candidate ||
			typeof candidate !== "object" ||
			Array.isArray(candidate)
		) {
			results.push({
				sourceKey: "",
				sessionId: "",
				queued: false,
				error: "Session submission must be an object.",
			});
			continue;
		}
		const value = candidate as Record<string, unknown>;
		const sourceKey = normalizeSourceKey(value.sourceKey);
		const sessionId =
			typeof value.sessionId === "string" &&
			/^\d{4}-\d{2}-\d{2} [^/\\\u0000-\u001f\u007f]{1,180}$/.test(
				value.sessionId,
			)
				? value.sessionId
				: null;
		if (sourceKey && sessionId) {
			if (!submissions.has(sourceKey)) {
				submissions.set(sourceKey, { sourceKey, sessionId });
				results.push({ sourceKey, sessionId, queued: false });
			}
		} else {
			const error = !sourceKey
				? "The audio source key must point to an .m4a file in a group/year folder."
				: "Session ID must start with YYYY-MM-DD followed by the session name.";
			results.push({
				sourceKey: typeof value.sourceKey === "string" ? value.sourceKey : "",
				sessionId: typeof value.sessionId === "string" ? value.sessionId : "",
				queued: false,
				error,
			});
		}
	}
	const sourceKeys = [...submissions.keys()];
	let nextIndex = 0;

	async function submitNext() {
		while (nextIndex < sourceKeys.length) {
			const sourceKey = sourceKeys[nextIndex++];
			const submission = submissions.get(sourceKey);
			if (!submission) continue;
			const result = results.find((item) => item.sourceKey === sourceKey);
			const idempotencyKey =
				"systemconcepts:" +
				createHash("sha256").update(sourceKey).digest("hex");

			try {
				const response = await fetch(JOBATARIUM_JOBS_URL, {
					method: "POST",
					headers: {
						authorization: "Bearer " + producerToken,
						"content-type": "application/json",
						"idempotency-key": idempotencyKey,
					},
					body: JSON.stringify({
						organizationId,
						handler: JOBATARIUM_HANDLER,
						payload: {
							arguments: { sourceKey },
							systemConcepts: {
								sessionId: submission.sessionId,
								requesterId,
								completionTarget: "systemconcepts",
							},
						},
					}),
					cache: "no-store",
					redirect: "error",
					signal: AbortSignal.timeout(15_000),
				});
				if (response.ok) {
					if (result) result.queued = true;
				} else {
					const bodyText = await response.text().catch(() => "");
					let body: any = null;
					try {
						body = bodyText ? JSON.parse(bodyText) : null;
					} catch {
						body = null;
					}
					const detail =
						typeof body?.error === "string"
							? body.error
							: typeof body?.message === "string"
								? body.message
								: bodyText ||
									response.statusText ||
									"No error details returned.";
					if (result)
						result.error =
							`Jobatarium rejected the job (HTTP ${response.status}): ${detail}`.slice(
								0,
								500,
							);
				}
			} catch (error) {
				if (result) {
					const detail =
						error instanceof Error ? error.message : "Network request failed.";
					result.error = `Could not reach Jobatarium: ${detail}`.slice(0, 500);
				}
			}
		}
	}

	await Promise.all(
		Array.from(
			{ length: Math.min(SUBMIT_CONCURRENCY, sourceKeys.length) },
			() => submitNext(),
		),
	);

	const queued = results.filter((result) => result.queued).length;
	const failed = results.length - queued;
	return NextResponse.json({ queued, failed, results });
}
