import Dialog from "@components/Widgets/Dialog";
import AutorenewIcon from "@icons/svg/Autorenew.svg";
import DescriptionIcon from "@icons/svg/Description.svg";
import ExpandLessIcon from "@icons/svg/ExpandLess.svg";
import ExpandMoreIcon from "@icons/svg/ExpandMore.svg";
import InfoIcon from "@icons/svg/Info.svg";
import UploadIcon from "@icons/svg/Upload.svg";
import { addSyncLog } from "@sync/sync";
import { SyncActiveStore, UpdateSessionsStore } from "@sync/syncState";
import Tab from "@ui/Tab";
import { logger as structuredLogger } from "@util/api/logger";
import { formatDuration } from "@util/data/string";
import { SessionsStore, useSessions } from "@util/domain/sessions";
import { useTranslations } from "@util/domain/translations";
import { useUpdateSessions } from "@util/domain/updateSessions";
import {
	forgetJobatariumRetries,
	getJobatariumSubmissionForSession,
	getPendingJobatariumRetries,
	rememberJobatariumFailures,
	subscribeToJobatariumRetries,
	submitJobatariumSessions,
} from "@util/domain/updateSessions/jobatariumSubmissions";
import { queueJobatariumSession } from "@util/domain/updateSessions/updateGroup";
import SessionIcon from "@widgets/SessionIcon";
import Tabs from "@widgets/Tabs";
import clsx from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./ProgressDialog.module.css";
import ProgressItem from "./ProgressItem";
import RecentSessionsTab from "./RecentSessionsTab";
import SyncLogPanel from "./SyncLogPanel";

export default function ProgressDialog() {
	const translations = useTranslations();
	const { busy, status, start, showUpdateDialog } =
		UpdateSessionsStore.useState();
	const {
		busy: syncing,
		progress: syncProgress,
		logs: syncLogs,
		debugLevel,
		needsSessionReload,
	} = SyncActiveStore.useState();

	// Fetch all sessions using useSessions hook
	const [allSessions, loadingSessions, groupMetadata] = useSessions([], {
		filterSessions: false,
		skipSync: true,
	});

	// Connect updateSessions controller
	const { updateGroup } = useUpdateSessions(groupMetadata || []);

	const wasBusyRef = useRef(false);
	const wasSyncingRef = useRef(false);
	const [currentTime, setCurrentTime] = useState(new Date().getTime());
	const [expandedItems, setExpandedItems] = useState(new Set<any>());
	const [isListExpanded, setListExpanded] = useState(true);
	const [activeTab, setActiveTab] = useState("updates");
	const [activeSyncingSessionId, setActiveSyncingSessionId] =
		useState<any>(null);
	const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
		"idle",
	);
	const [pendingRetries, setPendingRetries] = useState(0);
	const [retryingJobatarium, setRetryingJobatarium] = useState(false);
	const [queueingSessionId, setQueueingSessionId] = useState<string | null>(
		null,
	);

	useEffect(() => {
		const refreshPendingRetries = () =>
			setPendingRetries(getPendingJobatariumRetries().length);
		refreshPendingRetries();
		return subscribeToJobatariumRetries(refreshPendingRetries);
	}, []);

	const last50 = useMemo(() => {
		return [...(allSessions || [])]
			.sort((a, b) => b.id.localeCompare(a.id))
			.slice(0, 50);
	}, [allSessions]);

	useEffect(() => {
		if (needsSessionReload && !busy) {
			SessionsStore.update((s) => {
				s.counter++;
			});
			SyncActiveStore.update((s) => {
				s.needsSessionReload = false;
			});
		}
	}, [needsSessionReload, busy]);

	useEffect(() => {
		if (!busy) {
			setActiveSyncingSessionId(null);
		}
	}, [busy]);

	useEffect(() => {
		if (busy) {
			setCurrentTime(new Date().getTime());
			const interval = setInterval(() => {
				setCurrentTime(new Date().getTime());
			}, 1000);
			return () => clearInterval(interval);
		}
	}, [busy]);

	useEffect(() => {
		if (busy && !wasBusyRef.current) {
			UpdateSessionsStore.update((s) => {
				s.showUpdateDialog = true;
			});
			setTimeout(() => setExpandedItems(new Set<any>()), 0);
		}
		wasBusyRef.current = busy;
	}, [busy]);

	useEffect(() => {
		if (syncing && !wasSyncingRef.current) {
			// Keep the dialog open if sync starts
			UpdateSessionsStore.update((s) => {
				s.showUpdateDialog = true;
			});
			// Switch to log tab automatically when active background cloud sync starts
			setActiveTab("logs");
		}
		if (!syncing && wasSyncingRef.current) {
			SessionsStore.update((s) => {
				s.counter++;
			});
		}
		wasSyncingRef.current = syncing;
	}, [syncing]);

	const handleClose = () => {
		UpdateSessionsStore.update((s) => {
			s.showUpdateDialog = false;
		});
	};

	const handleUpdateSession = (session: any) => {
		if (updateGroup) {
			structuredLogger.debug(
				`[ProgressDialog] Requested targeted metadata update for session:`,
				{
					id: session.id,
					name: session.name,
					group: session.group,
					date: session.date,
					metadata: {
						hasTags: Array.isArray(session.tags) && session.tags.length > 0,
						hasDuration:
							typeof session.duration === "number" && session.duration > 0.5,
						hasSummary: !!session.summaryText || !!session.summary,
						hasTranscription: !!session.transcription,
						hasThumbnail: !!session.thumbnail,
					},
				},
			);
			setActiveSyncingSessionId(session.id);
			updateGroup(session.group, false, true, session.id); // updateAll = false, forceUpdate = true, targetSessionId = session.id
		}
	};

	const handleQueueSession = async (session: any) => {
		const sessionId = String(session?.id || session?.name || "");
		setQueueingSessionId(sessionId);
		try {
			await queueJobatariumSession(session.group, session);
			const sourceKey = getJobatariumSubmissionForSession(
				session.group,
				session,
			)?.sourceKey;
			if (sourceKey) forgetJobatariumRetries([sourceKey]);
		} finally {
			setQueueingSessionId(null);
		}
	};

	const handleRetryJobatarium = async () => {
		const pending = getPendingJobatariumRetries();
		if (pending.length === 0 || retryingJobatarium) return;
		setRetryingJobatarium(true);
		try {
			const results = [];
			for (let offset = 0; offset < pending.length; offset += 500) {
				results.push(
					...(await submitJobatariumSessions(
						pending.slice(offset, offset + 500),
					)),
				);
			}
			const failures = results.filter((result) => !result.queued);
			const successes = results.filter((result) => result.queued);
			rememberJobatariumFailures(failures);
			forgetJobatariumRetries(successes.map((result) => result.sourceKey));
			for (const result of successes) {
				addSyncLog(
					`[${result.group || "Jobatarium"}] Queued ${result.sessionId} for transcription.`,
					"success",
				);
			}
			for (const result of failures) {
				addSyncLog(
					`[${result.group || "Jobatarium"}] Retry failed for ${result.sessionId} (${result.sourceKey}): ${result.error || "Unknown error."}`,
					"warning",
				);
			}
			if (successes.length > 0) {
				addSyncLog(
					`Jobatarium retry queued ${successes.length} session(s); ${failures.length} still need attention.`,
					failures.length > 0 ? "warning" : "success",
				);
			}
		} finally {
			setRetryingJobatarium(false);
		}
	};

	if (!showUpdateDialog) {
		return null;
	}

	const duration = start && currentTime - start;
	const formattedDuration = formatDuration(duration);

	const visibleItems = status.filter(
		(item) => item.count > 0 || (item.errors && item.errors.length > 0),
	);
	const totalAdded = status.reduce(
		(acc, item) => acc + (item.addedCount || 0),
		0,
	);

	const toggleList = () => {
		setListExpanded(!isListExpanded);
	};

	const toggleItem = (name: any) => {
		const newSet = new Set(expandedItems);
		if (newSet.has(name)) {
			newSet.delete(name);
		} else {
			newSet.add(name);
		}
		setExpandedItems(newSet);
	};

	const logNotice = `${translations.UPDATE_LOG_LIMIT || "Only the latest 300 entries are retained."} ${debugLevel === "verbose" ? translations.UPDATE_LOG_VERBOSE_ON || "Verbose logging is enabled; earlier verbose entries may be missing." : translations.UPDATE_LOG_VERBOSE_OFF || "Verbose entries are excluded unless verbose logging is enabled."}`;

	const handleCopySyncLog = async () => {
		setCopyStatus("idle");
		const logText = [
			logNotice,
			...(syncLogs || []).map((log) => log.message),
		].join("\n");
		try {
			await navigator.clipboard.writeText(logText);
			setCopyStatus("copied");
		} catch {
			setCopyStatus("error");
		}
	};

	return (
		<Dialog
			onClose={handleClose}
			title={translations.UPDATE_SESSIONS}
			className={styles.dialog}
		>
			<div className={styles.dialogContainer}>
				{!!duration && (
					<div className={clsx(styles.timer, busy ? styles.busy : styles.idle)}>
						<AutorenewIcon
							className={clsx(styles.timerIcon, busy && styles.rotating)}
						/>
						<div className={styles.timerText}>{formattedDuration}</div>
					</div>
				)}

				<div className={styles.tabsWrapper}>
					<Tabs state={[activeTab, setActiveTab]} className={styles.tabs}>
						<Tab
							label={
								<span className={styles.tabLabel}>
									<SessionIcon className={styles.tabIcon} />
									{translations.UPDATES || "Updates"}
								</span>
							}
							value="updates"
						/>
						<Tab
							label={
								<span className={styles.tabLabel}>
									<UploadIcon className={styles.tabIcon} />
									{translations.LOG || translations.SYNC_LOG || "Log"}
									{syncing && <span className={styles.logBadge} />}
								</span>
							}
							value="logs"
						/>
						<Tab
							label={
								<span className={styles.tabLabel}>
									<DescriptionIcon className={styles.tabIcon} />
									{"Recent (50)"}
								</span>
							}
							value="recent"
						/>
					</Tabs>
				</div>

				<div className={styles.content}>
					{activeTab === "updates" && (
						<>
							<div
								className={styles.totalAdded}
								onClick={toggleList}
								style={{
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
								}}
							>
								<span className={styles.totalAddedText} style={{ flex: 1 }}>
									{translations.TOTAL_SESSIONS_ADDED}:{" "}
									<strong className={styles.countGlow}>{totalAdded}</strong>
								</span>
								{isListExpanded ? (
									<ExpandLessIcon className={styles.expandIcon} />
								) : (
									<ExpandMoreIcon className={styles.expandIcon} />
								)}
							</div>

							{isListExpanded && (
								<div className={styles.itemsContainer}>
									{visibleItems.map((item) => (
										<ProgressItem
											key={item.name}
											item={item}
											translations={translations}
											expanded={expandedItems.has(item.name)}
											onToggle={() => toggleItem(item.name)}
										/>
									))}
									{visibleItems.length === 0 && (
										<div className={styles.empty}>
											<InfoIcon className={styles.emptyIcon} />
											<div>{translations.NO_UPDATES}</div>
										</div>
									)}
								</div>
							)}
						</>
					)}

					{activeTab === "logs" && (
						<SyncLogPanel
							syncing={syncing}
							syncProgress={syncProgress}
							syncLogs={syncLogs}
							copyStatus={copyStatus}
							logNotice={logNotice}
							onCopy={handleCopySyncLog}
							pendingRetries={pendingRetries}
							retryingJobatarium={retryingJobatarium}
							onRetryJobatarium={handleRetryJobatarium}
						/>
					)}
					{activeTab === "recent" && (
						<RecentSessionsTab
							loadingSessions={loadingSessions}
							sessions={last50}
							busy={busy}
							activeSyncingSessionId={activeSyncingSessionId}
							onUpdateSession={handleUpdateSession}
							onQueueSession={handleQueueSession}
							queueingSessionId={queueingSessionId}
						/>
					)}
				</div>
			</div>
		</Dialog>
	);
}
