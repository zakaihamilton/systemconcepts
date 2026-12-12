import Cookies from "js-cookie";

export type JobatariumSessionSubmission = {
	sourceKey: string;
	sessionId: string;
	group?: string;
};

export type JobatariumSubmissionResult = JobatariumSessionSubmission & {
	queued: boolean;
	error?: string;
};

const RETRY_STORAGE_PREFIX = "jobatarium_submission_retries";
const RETRIES_UPDATED_EVENT = "jobatarium-submission-retries-updated";

function getRetryStorageKey() {
	const userId = String(Cookies.get("id") || "")
		.trim()
		.toLowerCase();
	return userId ? `${RETRY_STORAGE_PREFIX}:${userId}` : null;
}

export function getJobatariumSubmissionForSession(
	groupName: unknown,
	session: any,
	allowNameFallback = false,
): JobatariumSessionSubmission | null {
	const sessionName = String(session?.name || session?.id || "").trim();
	const sessionIdentifier = String(session?.id || sessionName).trim();
	const dateAndTitle = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/.exec(sessionIdentifier);
	const sessionDate =
		dateAndTitle?.[1] || String(session?.date || "").trim();
	const year =
		sessionDate.match(/^(\d{4})-\d{2}-\d{2}$/)?.[1];
	const title = dateAndTitle?.[2] || sessionName;
	const audioFiles = (Array.isArray(session?.files) ? session.files : [])
		.filter(
			(file: unknown): file is string =>
				typeof file === "string" && /\.m4a$/i.test(file),
		)
		.sort((a: string, b: string) => a.localeCompare(b));
	const fileName =
		audioFiles.at(-1)?.split("/").pop() ||
		(allowNameFallback && sessionDate && title
			? `${sessionDate} ${title}.m4a`
			: undefined);
	const group = String(groupName || "").trim();
	const sessionId = String(session?.id || session?.name || "").trim();

	if (!year || !fileName || !group || !sessionId) return null;
	return { group, sourceKey: `${group}/${year}/${fileName}`, sessionId };
}

export async function submitJobatariumSessions(
	sessions: JobatariumSessionSubmission[],
): Promise<JobatariumSubmissionResult[]> {
	if (sessions.length === 0) return [];
	try {
		const response = await fetch("/api/jobatarium/sessions", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ sessions }),
		});
		const payload = await response.json().catch(() => null);
		if (!response.ok || !payload || typeof payload !== "object") {
			const message =
				typeof payload?.error === "string"
					? payload.error
					: `System Concepts submission failed (HTTP ${response.status}).`;
			return sessions.map((session) => ({
				...session,
				queued: false,
				error: message,
			}));
		}
		const results = Array.isArray(payload.results) ? payload.results : [];
		const bySourceKey = new Map<string, JobatariumSubmissionResult>(
			results
				.filter((result: any) => result && typeof result.sourceKey === "string")
				.map((result: any) => [result.sourceKey, result]),
		);
		return sessions.map((session) => {
			const result = bySourceKey.get(session.sourceKey);
			return result
				? { ...session, ...result }
				: {
						...session,
						queued: false,
						error: "No submission result was returned by System Concepts.",
					};
		});
	} catch (error) {
		const message =
			error instanceof Error ? error.message : "Network request failed.";
		return sessions.map((session) => ({
			...session,
			queued: false,
			error: message,
		}));
	}
}

function readSubmissionRetries(): JobatariumSubmissionResult[] {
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

function writeSubmissionRetries(retries: JobatariumSubmissionResult[]) {
	if (typeof window === "undefined") return;
	const key = getRetryStorageKey();
	if (!key) return;
	try {
		if (retries.length > 0) localStorage.setItem(key, JSON.stringify(retries));
		else localStorage.removeItem(key);
		window.dispatchEvent(new Event(RETRIES_UPDATED_EVENT));
	} catch {
		// Keep the current session usable if browser storage is unavailable.
	}
}

export function getPendingJobatariumRetries() {
	return readSubmissionRetries();
}

export function subscribeToJobatariumRetries(listener: () => void) {
	if (typeof window === "undefined") return () => {};
	window.addEventListener(RETRIES_UPDATED_EVENT, listener);
	return () => window.removeEventListener(RETRIES_UPDATED_EVENT, listener);
}

export function rememberJobatariumFailures(
	results: JobatariumSubmissionResult[],
) {
	const failures = results.filter((result) => !result.queued);
	if (failures.length === 0) return;
	const retries = new Map(
		readSubmissionRetries().map((item) => [item.sourceKey, item]),
	);
	for (const failure of failures) retries.set(failure.sourceKey, failure);
	writeSubmissionRetries([...retries.values()]);
}

export function forgetJobatariumRetries(sourceKeys: string[]) {
	const retryKeys = new Set(sourceKeys);
	writeSubmissionRetries(
		readSubmissionRetries().filter((retry) => !retryKeys.has(retry.sourceKey)),
	);
}
