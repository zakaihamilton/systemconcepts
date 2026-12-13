import { logger as structuredLogger } from "@util/api/logger";
import Cookies from "js-cookie";
import { SYNC_BATCH_SIZE } from "../constants";
import { addSyncLog } from "../logs";
import type { SyncProgressTracker } from "../progressTracker";
import { SyncActiveStore } from "../syncState";
import { uploadFile } from "./uploadFile";

export async function uploadInBatches({
	files,
	operation,
	localPath,
	remotePath,
	progressTracker,
	logLabel,
	lockRead,
}: {
	files: any[];
	operation: "uploadNewFiles" | "uploadUpdates";
	localPath: string;
	remotePath: string;
	progressTracker: Pick<SyncProgressTracker, "updateProgress"> | null;
	logLabel: string;
	lockRead?: boolean;
}) {
	progressTracker?.updateProgress(operation, {
		processed: 0,
		total: files.length,
	});
	const createdFolders = new Set<any>();
	const updates = [];
	for (let i = 0; i < files.length; i += SYNC_BATCH_SIZE) {
		if (SyncActiveStore.getRawState().stopping) {
			addSyncLog("Upload stopped by user", "warning");
			break;
		}
		const batch = files.slice(i, i + SYNC_BATCH_SIZE);
		const progress = Math.min(i + batch.length, files.length);
		const percent = Math.round((progress / files.length) * 100);
		addSyncLog(
			`Uploading ${progress}/${files.length} (${percent}%)...`,
			"info",
		);
		progressTracker?.updateProgress(operation, {
			processed: progress,
			total: files.length,
		});
		const results = await Promise.all(
			batch.map((localFile) =>
				uploadFile({
					localFile,
					createdFolders,
					localPath,
					remotePath,
					logLabel,
					lockRead,
				}),
			),
		);
		updates.push(...results.filter(Boolean));
	}
	return updates;
}

export function createUploadResult(
	manifest: any[],
	toUpload: any[],
	updates: any[],
	stopping: boolean,
) {
	return {
		manifest,
		hasChanges: updates.length > 0,
		complete: updates.length === toUpload.length && !stopping,
		counts: {
			attempted: toUpload.length,
			succeeded: updates.length,
			failed: toUpload.length - updates.length,
		},
	};
}

export function completeUpload({
	manifest,
	toUpload,
	updates,
	start,
	fileLabel,
}: {
	manifest: any[];
	toUpload: any[];
	updates: any[];
	start: number;
	fileLabel: "new file(s)" | "update(s)";
}) {
	const duration = ((performance.now() - start) / 1000).toFixed(1);
	addSyncLog(
		`✓ Uploaded ${updates.length} ${fileLabel} in ${duration}s`,
		updates.length > 0 ? "success" : "info",
	);
	return createUploadResult(
		manifest,
		toUpload,
		updates,
		SyncActiveStore.getRawState().stopping,
	);
}

export function handleUploadError({
	error,
	manifest,
	step,
	readOnlyMessage,
}: {
	error: any;
	manifest: any[];
	step: "new files" | "updates";
	readOnlyMessage: string;
}) {
	if (
		error.status === 403 ||
		error === 403 ||
		error.message?.includes("ACCESS_DENIED")
	) {
		if (Cookies.get("role") === "visitor") {
			addSyncLog(
				"Visitor access restricted. Please contact Administrator for write access.",
				"warning",
			);
		} else {
			addSyncLog(readOnlyMessage, "warning");
		}
		return {
			manifest,
			hasChanges: false,
			complete: false,
			counts: { attempted: 0, succeeded: 0, failed: 1 },
		};
	}
	structuredLogger.error(`[Sync] Upload ${step} failed:`, error);
	addSyncLog(`Upload ${step} failed: ${error.message}`, "error");
	throw error;
}
