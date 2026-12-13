import "server-only";

import { createHash } from "node:crypto";

type QueueSubmission = { sourceKey: string; sessionId: string };

type QueueResult = QueueSubmission & {
	queued: boolean;
	error?: string;
};

type QueueOptions<T extends QueueSubmission> = {
	submissions: T[];
	organizationId: string;
	producerToken: string;
	handler: string;
	idempotencyPrefix: string;
	concurrency: number;
	requesterId: string;
	completionKind?: "metadata";
	buildArguments: (submission: T) => Record<string, unknown>;
	buildSystemConcepts?: (
		submission: T,
		requesterId: string,
	) => Record<string, unknown>;
};

export async function submitJobatariumJobs<T extends QueueSubmission>({
	submissions,
	organizationId,
	producerToken,
	handler,
	idempotencyPrefix,
	concurrency,
	requesterId,
	completionKind,
	buildArguments,
	buildSystemConcepts,
}: QueueOptions<T>): Promise<QueueResult[]> {
	const results: QueueResult[] = submissions.map((submission) => ({
		sourceKey: submission.sourceKey,
		sessionId: submission.sessionId,
		queued: false,
	}));
	let nextIndex = 0;

	async function submitNext() {
		while (nextIndex < submissions.length) {
			const index = nextIndex++;
			const submission = submissions[index];
			const result = results[index];
			if (!submission || !result) continue;
			const idempotencyKey =
				idempotencyPrefix +
				createHash("sha256").update(submission.sourceKey).digest("hex");
			try {
				const response = await fetch("https://jobatarium.vercel.app/api/jobs", {
					method: "POST",
					headers: {
						authorization: `Bearer ${producerToken}`,
						"content-type": "application/json",
						"idempotency-key": idempotencyKey,
					},
					body: JSON.stringify({
						organizationId,
						handler,
						payload: {
							arguments: buildArguments(submission),
							systemConcepts: buildSystemConcepts
								? buildSystemConcepts(submission, requesterId)
								: {
										sessionId: submission.sessionId,
										requesterId,
										completionTarget: "systemconcepts",
										...(completionKind && { completionKind }),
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
								: bodyText || "No error details returned.";
					result.error =
						`Jobatarium rejected the job (HTTP ${response.status}): ${detail || response.statusText}`.slice(
							0,
							500,
						);
				}
			} catch (error) {
				const detail =
					error instanceof Error ? error.message : "Network request failed.";
				result.error = `Could not reach Jobatarium: ${detail}`.slice(0, 500);
			}
		}
	}

	await Promise.all(
		Array.from({ length: Math.min(concurrency, submissions.length) }, () =>
			submitNext(),
		),
	);
	return results;
}
