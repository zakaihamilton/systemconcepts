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
