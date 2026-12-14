import {
	createJobatariumRetryStore,
	forgetJobatariumRetries as forgetRetries,
	rememberFailedJobatariumRetries,
} from "./jobatariumRetryStore";

export type JobatariumMetadataSubmission = {
	group: string;
	year: string;
	sessionId: string;
	sourceKey: string;
	transcriptKey?: string;
	tags: string[];
};

export type JobatariumMetadataResult = JobatariumMetadataSubmission & {
	queued: boolean;
	error?: string;
};

const BATCH_SIZE = 100;
const retryStore = createJobatariumRetryStore<JobatariumMetadataResult>(
	"jobatarium_metadata_retries",
	"jobatarium-metadata-retries-updated",
);

export function getJobatariumMetadataSubmission(
	session: any,
): JobatariumMetadataSubmission | null {
	if (!session || session.type === "image") return null;
	const group = String(session.group || "").trim();
	const sessionId = String(session.id || "").trim();
	const date = /^([0-9]{4})-[0-9]{2}-[0-9]{2}\s+.+$/.exec(sessionId);
	const year = String(session.year || date?.[1] || "").trim();
	if (
		!group ||
		!sessionId ||
		!/^\d{4}$/.test(year) ||
		!/^\d{4}-\d{2}-\d{2} [^/\\\u0000-\u001f\u007f]{1,180}$/.test(sessionId)
	) {
		return null;
	}
	const relativePath = (file: unknown) => {
		if (typeof file !== "string") return null;
		const name = file.split("/").pop() || "";
		if (
			!name ||
			name === "." ||
			name === ".." ||
			/[\\\u0000-\u001f\u007f]/.test(name)
		) {
			return null;
		}
		return `${group}/${year}/${name}`;
	};
	const transcriptFiles = Array.isArray(session.files) ? session.files : [];
	const transcriptFile =
		transcriptFiles.find(
			(file: unknown) => typeof file === "string" && /\.txt$/i.test(file),
		) ||
		transcriptFiles.find(
			(file: unknown) => typeof file === "string" && /\.vtt$/i.test(file),
		);
	const mediaFiles = Array.isArray(session.mediaFiles)
		? session.mediaFiles
		: [];
	const mediaFile = mediaFiles.find(
		(file: unknown) => typeof file === "string" && /\.(m4a|mp4)$/i.test(file),
	);
	const transcriptKey = relativePath(transcriptFile);
	const sourceKey = relativePath(mediaFile) || transcriptKey;
	if (!sourceKey) return null;
	return {
		group,
		year,
		sessionId,
		sourceKey,
		...(transcriptKey && { transcriptKey }),
		tags: Array.isArray(session.tags)
			? session.tags.filter(
					(tag: unknown): tag is string => typeof tag === "string",
				)
			: [],
	};
}

export function getPendingJobatariumMetadataRetries() {
	return retryStore.read();
}

export function subscribeToJobatariumMetadataRetries(listener: () => void) {
	return retryStore.subscribe(listener);
}

export function rememberJobatariumMetadataFailures(
	results: JobatariumMetadataResult[],
) {
	rememberFailedJobatariumRetries(retryStore, results);
}

export function forgetJobatariumMetadataRetries(sourceKeys: string[]) {
	forgetRetries(retryStore, sourceKeys);
}

export async function submitJobatariumMetadataSessions(
	sessions: JobatariumMetadataSubmission[],
	options: { freshAttempt?: boolean } = {},
): Promise<JobatariumMetadataResult[]> {
	const output: JobatariumMetadataResult[] = [];
	const retryToken = options.freshAttempt ? crypto.randomUUID() : undefined;
	for (let offset = 0; offset < sessions.length; offset += BATCH_SIZE) {
		const batch = sessions.slice(offset, offset + BATCH_SIZE);
		try {
			const response = await fetch("/api/jobatarium/metadata-sessions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					sessions: batch,
					...(retryToken && { retryToken }),
				}),
			});
			const payload = await response.json().catch(() => null);
			const bySourceKey = new Map<string, JobatariumMetadataResult>(
				(Array.isArray(payload?.results) ? payload.results : [])
					.filter((item: any) => item && typeof item.sourceKey === "string")
					.map((item: JobatariumMetadataResult) => [item.sourceKey, item]),
			);
			for (const session of batch) {
				const result = bySourceKey.get(session.sourceKey);
				output.push(
					result
						? { ...session, ...result }
						: {
								...session,
								queued: false,
								error:
									!response.ok && typeof payload?.error === "string"
										? payload.error
										: `No queue result returned (HTTP ${response.status}).`,
							},
				);
			}
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Network request failed.";
			output.push(
				...batch.map((session) => ({
					...session,
					queued: false,
					error: message,
				})),
			);
		}
	}
	return output;
}
