import "server-only";

import { NextResponse } from "next/server";
import {
	authorizeJobatariumRequest,
	getJobatariumProducerConfig,
	jobatariumConfigurationError,
	readJobatariumSessions,
} from "../request";
import { submitJobatariumJobs } from "../submitJobs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JOBATARIUM_HANDLER = "screens.session-metadata.process";
const MAX_SESSIONS = 100;
const MAX_KEY_LENGTH = 512;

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
	const authorization = await authorizeJobatariumRequest(request, true);
	if ("error" in authorization) return authorization.error;
	const batch = await readJobatariumSessions(request, MAX_SESSIONS);
	if ("error" in batch) return batch.error;
	const config = getJobatariumProducerConfig();
	if (!config) return jobatariumConfigurationError();
	const { requesterId } = authorization;
	const { sessions, retryToken } = batch;

	const results: Array<{
		sourceKey: string;
		sessionId: string;
		queued: boolean;
		error?: string;
	}> = [];
	const submissions = new Map<string, MetadataSubmission>();
	for (const candidate of sessions) {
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
	}

	results.push(
		...(await submitJobatariumJobs({
			submissions: [...submissions.values()],
			...config,
			handler: JOBATARIUM_HANDLER,
			idempotencyPrefix: `systemconcepts:metadata:${retryToken ? `${retryToken}:` : ""}`,
			concurrency: 5,
			requesterId,
			buildArguments: (submission) => ({
				sourceKey: submission.sourceKey,
				transcriptKey: submission.transcriptKey,
				sessionId: submission.sessionId,
				group: submission.group,
				year: submission.year,
				existingTags: submission.tags,
				targetLanguage: "English",
			}),
			buildSystemConcepts: (submission, id) => ({
				sessionId: submission.sessionId,
				group: submission.group,
				requesterId: id,
				completionTarget: "systemconcepts",
				completionKind: "metadata",
			}),
		})),
	);
	return NextResponse.json({
		queued: results.filter((result) => result.queued).length,
		failed: results.filter((result) => !result.queued).length,
		results,
	});
}
