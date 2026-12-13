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

const JOBATARIUM_HANDLER = "screens.transcriber.process";
const MAX_SOURCE_KEYS = 500;
const MAX_SOURCE_KEY_LENGTH = 512;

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
	const authorization = await authorizeJobatariumRequest(request);
	if ("error" in authorization) return authorization.error;
	const batch = await readJobatariumSessions(request, MAX_SOURCE_KEYS);
	if ("error" in batch) return batch.error;
	const config = getJobatariumProducerConfig();
	if (!config) return jobatariumConfigurationError();
	const { requesterId } = authorization;
	const { sessions } = batch;

	const submittedSessions = sessions;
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
	results.push(
		...(await submitJobatariumJobs({
			submissions: [...submissions.values()],
			...config,
			handler: JOBATARIUM_HANDLER,
			idempotencyPrefix: "systemconcepts:",
			concurrency: 5,
			requesterId,
			buildArguments: (submission) => ({ sourceKey: submission.sourceKey }),
		})),
	);

	const queued = results.filter((result) => result.queued).length;
	const failed = results.length - queued;
	return NextResponse.json({ queued, failed, results });
}
