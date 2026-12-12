"use client";

import { SyncActiveStore, UpdateSessionsStore } from "@sync/syncState";
import { addSyncLog } from "@sync/sync";
import { SessionsStore, useSessions } from "@util/domain/sessions";
import { useUpdateSessions } from "@util/domain/updateSessions";
import Cookies from "js-cookie";
import { useEffect, useRef } from "react";

type Completion = { jobId: string; group: string; sessionId: string };

export default function JobatariumCompletionWatcher() {
	const [, loading, groups] = useSessions([], {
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
				for (const completion of completions) {
					if (stopped || UpdateSessionsStore.getRawState().busy) return;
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
								`[${completion.group}] Refreshed metadata after Jobatarium completed ${completion.sessionId}.`,
								"success",
							);
						}
					} catch (error) {
						addSyncLog(
							`[${completion.group}] Automatic metadata refresh failed for ${completion.sessionId}: ${String(error)}`,
							"warning",
						);
					}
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
	}, [signedIn, loading, groups, updateGroup, busy]);

	return null;
}
