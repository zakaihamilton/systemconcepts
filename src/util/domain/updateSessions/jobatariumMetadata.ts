import Cookies from "js-cookie";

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

const RETRY_STORAGE_PREFIX = "jobatarium_metadata_retries";
const RETRIES_UPDATED_EVENT = "jobatarium-metadata-retries-updated";
const BATCH_SIZE = 100;

function getRetryStorageKey() {
	const userId = String(Cookies.get("id") || "")
		.trim()
		.toLowerCase();
	return userId ? `${RETRY_STORAGE_PREFIX}:${userId}` : null;
}

function readRetries(): JobatariumMetadataResult[] {
	if (typeof window === "undefined") return [];
	const key = getRetryStorageKey();
	if (!key) return [];
	try {
		const value = JSON.parse(localStorage.getItem(key) || "[]");
		return Array.isArray(value)
			? value.filter(
					(item) =>
						item &&
						typeof item.sourceKey === "string" &&
						typeof item.sessionId === "string" &&
						typeof item.error === "string",
				)
			: [];
	} catch {
		return [];
	}
}

function writeRetries(retries: JobatariumMetadataResult[]) {
	if (typeof window === "undefined") return;
	const key = getRetryStorageKey();
	if (!key) return;
	try {
		if (retries.length) localStorage.setItem(key, JSON.stringify(retries));
		else localStorage.removeItem(key);
		window.dispatchEvent(new Event(RETRIES_UPDATED_EVENT));
	} catch {
		// A storage quota issue should not prevent queueing.
	}
}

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
	return readRetries();
}

export function subscribeToJobatariumMetadataRetries(listener: () => void) {
	if (typeof window === "undefined") return () => {};
	window.addEventListener(RETRIES_UPDATED_EVENT, listener);
	return () => window.removeEventListener(RETRIES_UPDATED_EVENT, listener);
}

export function rememberJobatariumMetadataFailures(
	results: JobatariumMetadataResult[],
) {
	const failures = results.filter((result) => !result.queued);
	if (!failures.length) return;
	const retries = new Map(readRetries().map((item) => [item.sourceKey, item]));
	for (const failure of failures) retries.set(failure.sourceKey, failure);
	writeRetries([...retries.values()]);
}

export function forgetJobatariumMetadataRetries(sourceKeys: string[]) {
	const keys = new Set(sourceKeys);
	writeRetries(readRetries().filter((item) => !keys.has(item.sourceKey)));
}

export async function submitJobatariumMetadataSessions(
	sessions: JobatariumMetadataSubmission[],
): Promise<JobatariumMetadataResult[]> {
	const output: JobatariumMetadataResult[] = [];
	for (let offset = 0; offset < sessions.length; offset += BATCH_SIZE) {
		const batch = sessions.slice(offset, offset + BATCH_SIZE);
		// Legacy session metadata can contain more tags than the API accepts.
		// Keep valid hints within the API's limits so those sessions can still
		// be retried without dropping their usable tags.
		const requestBatch = batch.map((session) => ({
			...session,
			tags: (Array.isArray(session.tags) ? session.tags : [])
				.filter((tag) => typeof tag === "string" && tag.length <= 100)
				.slice(0, 100),
		}));
		try {
			const response = await fetch("/api/jobatarium/metadata-sessions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sessions: requestBatch }),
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
