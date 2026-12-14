import { registerToolbar, useToolbar } from "@components/Toolbar";
import ExpandLessIcon from "@icons/svg/ExpandLess.svg";
import ExpandMoreIcon from "@icons/svg/ExpandMore.svg";
import UpdateIcon from "@icons/svg/Update.svg";
import UploadIcon from "@icons/svg/Upload.svg";
import VisibilityIcon from "@icons/svg/Visibility.svg";
import VisibilityOffIcon from "@icons/svg/VisibilityOff.svg";
import { addSyncLog } from "@sync/sync";
import Collapse from "@ui/Collapse";
import IconButton from "@ui/IconButton";
import { useDeviceType, useStyles } from "@util/browser/styles";
import { formatDuration } from "@util/data/string";
import { GroupsStore } from "@util/domain/groups";
import { useSessions } from "@util/domain/sessions";
import { useTranslations } from "@util/domain/translations";
import { useUpdateSessions } from "@util/domain/updateSessions";
import {
	forgetJobatariumMetadataRetries,
	getJobatariumMetadataSubmission,
	getPendingJobatariumMetadataRetries,
	type JobatariumMetadataResult,
	rememberJobatariumMetadataFailures,
	submitJobatariumMetadataSessions,
	subscribeToJobatariumMetadataRetries,
} from "@util/domain/updateSessions/jobatariumMetadata";
import Table from "@widgets/Table";
import Tooltip from "@widgets/Tooltip";
import Cookies from "js-cookie";
import { useEffect, useMemo, useRef, useState } from "react";
import ProgressDialog from "../ProgressDialog";
import styles from "./Groups.module.css";
import {
	buildGroupColumns,
	createGroupRowMapper,
	hasActiveProgress,
} from "./groupTableConfig";
import { importGroupsFile } from "./importGroupsFile";
import { useGroupStorageSizes } from "./useGroupStorageSizes";

registerToolbar("Groups");

function recordMetadataSubmissionResults(
	results: JobatariumMetadataResult[],
	queuedLabel: string,
	failedLabel: string,
	logFailureDetails = false,
) {
	const queued = results.filter((result) => result.queued);
	const failed = results.filter((result) => !result.queued);
	rememberJobatariumMetadataFailures(failed);
	forgetJobatariumMetadataRetries(queued.map((result) => result.sourceKey));
	if (logFailureDetails) {
		for (const result of failed) {
			addSyncLog(
				`[${result.group}] English metadata submission failed for ${result.sessionId}: ${result.error || "Unknown error."}`,
				"warning",
			);
		}
	}
	const status = `${queuedLabel} ${queued.length}; ${failed.length} ${failedLabel}.`;
	addSyncLog(
		`Jobatarium English metadata: ${status}`,
		failed.length ? "warning" : "success",
	);
	return status;
}

export default function Groups() {
	const translations = useTranslations();
	const isMobile = useDeviceType() !== "desktop";
	const { counter, showDisabled } = GroupsStore.useState();
	const [sessions, loading, groups, setGroups] = useSessions([counter], {
		filterSessions: false,
	});
	const isAdmin = Cookies.get("role") === "admin";
	const [queueingMetadata, setQueueingMetadata] = useState(false);
	const [retryingMetadata, setRetryingMetadata] = useState(false);
	const [pendingMetadataRetries, setPendingMetadataRetries] = useState(0);
	const [metadataFailures, setMetadataFailures] = useState<
		JobatariumMetadataResult[]
	>([]);
	const [metadataQueueStatus, setMetadataQueueStatus] = useState("");
	const [metadataDetailsExpanded, setMetadataDetailsExpanded] = useState(true);
	const {
		status,
		busy,
		start,
		updateSessions,
		updateAllSessions,
		updateAllMetadataCurrentYear,
		updateRecentSessions,
		updateGroup,
	} = useUpdateSessions(groups);
	const isSignedIn = Cookies.get("id") && Cookies.get("hash");
	// Keep the actions visible when the browser's online flag is stale. The
	// per-group menu already behaves this way, and the update functions handle
	// request failures themselves.
	const syncEnabled = !!isSignedIn;
	const fileInputRef = useRef<HTMLInputElement>(null);
	const groupSizes = useGroupStorageSizes(groups, counter, busy);
	const metadataSubmissions = useMemo(
		() =>
			(sessions || [])
				.filter((session: any) => session.type !== "image")
				.map((session: any) => getJobatariumMetadataSubmission(session))
				.filter(Boolean),
		[sessions],
	);

	useEffect(() => {
		const refreshRetries = () => {
			const retries = getPendingJobatariumMetadataRetries();
			setPendingMetadataRetries(retries.length);
			setMetadataFailures(retries);
		};
		refreshRetries();
		return subscribeToJobatariumMetadataRetries(refreshRetries);
	}, []);

	const animatedClassName = useStyles(styles, {
		animated: busy,
	});

	const updateSessionsWithSync = async () => {
		if (typeof updateSessions === "function")
			await updateSessions(showDisabled);
	};

	const updateAllSessionsWithSync = async () => {
		if (typeof updateAllSessions === "function")
			await updateAllSessions(showDisabled);
	};

	const updateAllMetadataCurrentYearWithSync = async () => {
		if (typeof updateAllMetadataCurrentYear === "function")
			await updateAllMetadataCurrentYear(showDisabled);
	};

	const updateRecentSessionsWithSync = async () => {
		if (typeof updateRecentSessions === "function")
			await updateRecentSessions(showDisabled);
	};

	const [currentTime, setCurrentTime] = useState(new Date().getTime());
	const sessionCounts = useMemo(() => {
		const counts: Record<string, number> = {};
		if (sessions) {
			for (const session of sessions) {
				const group = session.group;
				counts[group] = (counts[group] || 0) + 1;
			}
		}
		return counts;
	}, [sessions]);

	useEffect(() => {
		if (busy) {
			const interval = setInterval(() => {
				setCurrentTime(new Date().getTime());
			}, 1000);
			return () => clearInterval(interval);
		}
	}, [busy]);

	const duration = start && currentTime - start;
	const formattedDuration = formatDuration(duration);

	const handleImportGroups = () => {
		fileInputRef.current?.click();
	};

	const handleFileChange = async (event: any) => {
		await importGroupsFile(event.target.files?.[0], setGroups);
		// Reset file input
		event.target.value = "";
	};

	const queueEnglishMetadata = async () => {
		if (!metadataSubmissions.length || queueingMetadata) return;
		const accepted = window.confirm(
			translations.QUEUE_ENGLISH_METADATA_CONFIRM.replace(
				"{count}",
				String(metadataSubmissions.length),
			),
		);
		if (!accepted) return;
		setQueueingMetadata(true);
		setMetadataQueueStatus("");
		try {
			const results =
				await submitJobatariumMetadataSessions(metadataSubmissions);
			setMetadataQueueStatus(
				recordMetadataSubmissionResults(results, "Queued", "failed", true),
			);
		} catch (error) {
			const status = `Queueing failed: ${error instanceof Error ? error.message : String(error)}`;
			setMetadataQueueStatus(status);
			addSyncLog(`Jobatarium English metadata ${status}`, "warning");
		} finally {
			setQueueingMetadata(false);
		}
	};

	const retryEnglishMetadata = async () => {
		const retries = getPendingJobatariumMetadataRetries();
		if (!retries.length || retryingMetadata) return;
		setRetryingMetadata(true);
		try {
			const results = await submitJobatariumMetadataSessions(retries, {
				freshAttempt: true,
			});
			setMetadataQueueStatus(
				recordMetadataSubmissionResults(
					results,
					"Retry queued",
					"still failed",
				),
			);
		} catch (error) {
			const status = `Retry request failed: ${error instanceof Error ? error.message : String(error)}`;
			setMetadataQueueStatus(status);
			addSyncLog(`Jobatarium English metadata ${status}`, "warning");
		} finally {
			setRetryingMetadata(false);
			setMetadataFailures(getPendingJobatariumMetadataRetries());
		}
	};

	const toolbarItems = [
		isAdmin &&
			syncEnabled && {
				id: "queue_english_metadata",
				name: queueingMetadata
					? translations.QUEUEING_ENGLISH_METADATA
					: `${translations.QUEUE_ENGLISH_METADATA} (${metadataSubmissions.length})`,
				icon: (
					<UpdateIcon
						className={queueingMetadata ? animatedClassName : undefined}
					/>
				),
				onClick: queueEnglishMetadata,
				disabled:
					loading || queueingMetadata || metadataSubmissions.length === 0,
				location: "header",
				menu: true,
			},
		isAdmin &&
			syncEnabled &&
			pendingMetadataRetries > 0 && {
				id: "retry_english_metadata",
				name: retryingMetadata
					? translations.RETRYING_METADATA
					: `${translations.RETRY_FAILED_METADATA} (${pendingMetadataRetries})`,
				icon: (
					<UpdateIcon
						className={retryingMetadata ? animatedClassName : undefined}
					/>
				),
				onClick: retryEnglishMetadata,
				disabled: retryingMetadata || queueingMetadata,
				location: "header",
				menu: true,
			},
		!!busy && {
			id: "busy",
			name: (
				<span>
					{translations.SYNCING}
					<br />
					{!!duration && formattedDuration}
				</span>
			),
			icon: <UpdateIcon className={animatedClassName} />,
			location: "header",
			menu: true,
		},
		!busy &&
			syncEnabled && {
				id: "sync_sessions",
				name: translations.SYNC_SESSIONS,
				icon: <UpdateIcon className={animatedClassName} />,
				onClick: updateSessionsWithSync,
				location: "header",
				menu: true,
			},
		!busy &&
			syncEnabled && {
				id: "sync_all_sessions",
				name: translations.SYNC_ALL_SESSIONS,
				icon: <UpdateIcon className={animatedClassName} />,
				onClick: updateAllSessionsWithSync,
				location: "header",
				menu: true,
			},
		!busy &&
			syncEnabled && {
				id: "update_recent_sessions",
				name: translations.UPDATE_RECENT_SESSIONS,
				icon: <UpdateIcon className={animatedClassName} />,
				onClick: updateRecentSessionsWithSync,
				location: "header",
				menu: true,
			},
		!busy &&
			syncEnabled && {
				id: "update_metadata_all_current_year",
				name: translations.UPDATE_METADATA_CURRENT_YEAR,
				icon: <UpdateIcon className={animatedClassName} />,
				onClick: updateAllMetadataCurrentYearWithSync,
				location: "header",
				menu: true,
			},
		{
			id: "showDisabled",
			name: showDisabled
				? translations.HIDE_DISABLED_GROUPS
				: translations.SHOW_DISABLED_GROUPS,
			icon: showDisabled ? <VisibilityOffIcon /> : <VisibilityIcon />,
			onClick: () =>
				GroupsStore.update((s) => {
					s.showDisabled = !s.showDisabled;
				}),
			location: "header",
			menu: true,
		},
		!busy && {
			id: "import_groups",
			name: translations.IMPORT_GROUPS || "Import Groups",
			icon: <UploadIcon />,
			onClick: handleImportGroups,
			location: "header",
			menu: true,
		},
	];

	useToolbar({
		id: "Groups",
		items: toolbarItems,
		depends: [
			syncEnabled,
			busy,
			translations,
			Math.floor(duration / 1000),
			groups,
			showDisabled,
			metadataSubmissions.length,
			queueingMetadata,
			retryingMetadata,
			pendingMetadataRetries,
			currentTime,
		],
	});

	const withProgress = (status || []).some(hasActiveProgress);

	const columns = buildGroupColumns({
		translations,
		withProgress,
		isMobile,
		busy,
	});

	const mapper = createGroupRowMapper({
		translations,
		status,
		updateGroup,
		sessions,
		setGroups,
		groupSizes,
		sessionCounts,
		styles,
	});

	return (
		<>
			{(metadataQueueStatus || metadataFailures.length > 0) &&
				isAdmin &&
				syncEnabled && (
					<section
						className={
							metadataFailures.length
								? styles.metadataFailurePanel
								: styles.metadataStatus
						}
						role={metadataFailures.length ? "alert" : "status"}
						aria-live={metadataFailures.length ? "assertive" : "polite"}
					>
						<div className={styles.metadataFailureSummary}>
							<p>
								{metadataQueueStatus ||
									`${metadataFailures.length} metadata submissions still need retry.`}
							</p>
							{metadataFailures.length > 0 && (
								<Tooltip
									title={
										metadataDetailsExpanded
											? "Collapse retry details"
											: "Expand retry details"
									}
								>
									<IconButton
										className={styles.metadataFailureToggle}
										aria-label={
											metadataDetailsExpanded
												? "Collapse retry details"
												: "Expand retry details"
										}
										aria-expanded={metadataDetailsExpanded}
										aria-controls="metadata-failure-details"
										size="small"
										onClick={() =>
											setMetadataDetailsExpanded((expanded) => !expanded)
										}
									>
										{metadataDetailsExpanded ? (
											<ExpandLessIcon />
										) : (
											<ExpandMoreIcon />
										)}
									</IconButton>
								</Tooltip>
							)}
						</div>
						{metadataFailures.length > 0 && (
							<Collapse
								in={metadataDetailsExpanded}
								timeout="auto"
							>
								<div
									id="metadata-failure-details"
									aria-hidden={!metadataDetailsExpanded}
									inert={!metadataDetailsExpanded}
								>
									<h2>Failure details ({metadataFailures.length})</h2>
									<ul className={styles.metadataFailureList}>
										{metadataFailures.map((failure) => (
											<li key={failure.sourceKey}>
												<strong>{failure.sessionId}</strong>
												<span>
													{failure.group} · {failure.sourceKey}
												</span>
												<p>
													{failure.error ||
														"The service did not provide an error message."}
												</p>
											</li>
										))}
									</ul>
								</div>
							</Collapse>
						)}
					</section>
				)}
			<input
				ref={fileInputRef}
				type="file"
				accept=".json"
				style={{ display: "none" }}
				onChange={handleFileChange}
			/>
			<Table
				name="groups"
				store={GroupsStore}
				columns={columns}
				data={groups.filter((item: any) => !item.disabled || showDisabled)}
				refresh={() => {
					GroupsStore.update((s) => {
						s.counter++;
					});
				}}
				viewModes={{
					list: {
						className: busy
							? withProgress
								? styles.listItemWithProgress
								: styles.listItem
							: withProgress
								? styles.listItemWithProgressAndColor
								: styles.listItemWithColor,
					},
					table: null,
				}}
				mapper={mapper}
				loading={loading}
				depends={[
					translations,
					status,
					updateGroup,
					sessions,
					showDisabled,
					groupSizes,
					sessionCounts,
				]}
			/>
			<ProgressDialog />
		</>
	);
}
