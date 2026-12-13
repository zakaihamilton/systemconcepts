"use client";

import { addSyncLog } from "@sync/sync";
import { SyncActiveStore, UpdateSessionsStore } from "@sync/syncState";
import { SessionsStore, useSessions } from "@util/domain/sessions";
import { useUpdateSessions } from "@util/domain/updateSessions";
import {
	getJobatariumMetadataSubmission,
	type JobatariumMetadataResult,
	rememberJobatariumMetadataFailures,
} from "@util/domain/updateSessions/jobatariumMetadata";
import Cookies from "js-cookie";
import { useEffect, useRef } from "react";

type Completion = {
	jobId: string;
	group: string;
	sessionId: string;
	completionKind?: "transcription" | "metadata";
	status?: "completed" | "failed";
	error?: string;
	sourceKey?: string;
};

export default function JobatariumCompletionWatcher() {
	const [allSessions, loading, groups] = useSessions([], {
		filterSessions: false,
		skipSync: true,
		active: false,
	});
	const { updateGroup, busy } = useUpdateSessions(groups || []);
	const processing = useRef(false);
	const signedIn = Boolean(Cookies.get("id") && Cookies.get("hash"));

	useEffect(() => {
		if (!signedIn || loading || busy || !Array.isArray(groups) || !updateGroup)
			return;
		let stopped = false;

		const processCompletions = async () => {
			if (
				stopped ||
				processing.current ||
				!navigator.onLine ||
				document.visibilityState === "hidden"
			) {
				return;
			}
			processing.current = true;
			try {
				const response = await fetch("/api/jobatarium/completions", {
					cache: "no-store",
				});
				if (!response.ok) return;
				const payload = await response.json();
				const completions: Completion[] = Array.isArray(payload?.completions)
					? payload.completions
					: [];
				let metadataCompleted = 0;
				let metadataFailed = 0;
				for (const completion of completions) {
					if (stopped || UpdateSessionsStore.getRawState().busy) return;
					if (completion.status === "failed") {
						if (completion.completionKind === "metadata") {
							const session = (allSessions || []).find(
								(item: any) =>
									item.group === completion.group &&
									item.id === completion.sessionId,
							);
							const submission =
								getJobatariumMetadataSubmission(session) ||
								(completion.sourceKey
									? {
											group: completion.group,
											year: completion.sessionId.slice(0, 4),
											sessionId: completion.sessionId,
											sourceKey: completion.sourceKey,
											tags: [],
										}
									: null);
							if (submission) {
								rememberJobatariumMetadataFailures([
									{
										...submission,
										queued: false,
										error:
											completion.error || "Jobatarium metadata job failed.",
									} satisfies JobatariumMetadataResult,
								]);
							}
						}
						const acknowledged = await fetch(
							`/api/jobatarium/completions?jobId=${encodeURIComponent(completion.jobId)}`,
							{ method: "DELETE" },
						);
						if (acknowledged.ok) {
							if (completion.completionKind === "metadata") {
								metadataFailed++;
							}
							addSyncLog(
								`[${completion.group}] Jobatarium ${completion.completionKind || "transcription"} job failed for ${completion.sessionId}: ${completion.error || "No error details returned."}`,
								"warning",
							);
						}
						continue;
					}
					if (!groups.some((group: any) => group.name === completion.group)) {
						continue;
					}
					try {
						await updateGroup(
							completion.group,
							false,
							true,
							completion.sessionId,
						);
						const acknowledged = await fetch(
							`/api/jobatarium/completions?jobId=${encodeURIComponent(completion.jobId)}`,
							{ method: "DELETE" },
						);
						if (acknowledged.ok) {
							SessionsStore.update((state: any) => {
								state.counter++;
							});
							SyncActiveStore.update((state: any) => {
								state.needsSessionReload = false;
							});
							addSyncLog(
								`[${completion.group}] ${completion.completionKind === "metadata" ? "Applied English summary and tags for" : "Refreshed metadata after Jobatarium completed"} ${completion.sessionId}.`,
								"success",
							);
							if (completion.completionKind === "metadata") {
								metadataCompleted++;
							}
						}
					} catch (error) {
						addSyncLog(
							`[${completion.group}] Automatic metadata refresh failed for ${completion.sessionId}: ${String(error)}`,
							"warning",
						);
					}
				}
				if (metadataCompleted || metadataFailed) {
					addSyncLog(
						`Jobatarium English metadata: ${metadataCompleted} completed; ${metadataFailed} failed.`,
						metadataFailed ? "warning" : "success",
					);
				}
			} catch {
				// Keep pending events in object storage; the next poll retries them.
			} finally {
				processing.current = false;
			}
		};

		void processCompletions();
		const interval = window.setInterval(
			() => void processCompletions(),
			30_000,
		);
		const processWhenVisible = () => {
			if (document.visibilityState === "visible") void processCompletions();
		};
		window.addEventListener("online", processCompletions);
		document.addEventListener("visibilitychange", processWhenVisible);
		return () => {
			stopped = true;
			window.clearInterval(interval);
			window.removeEventListener("online", processCompletions);
			document.removeEventListener("visibilitychange", processWhenVisible);
		};
	}, [signedIn, loading, groups, updateGroup, busy, allSessions]);

	return null;
}
