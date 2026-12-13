import { LOCAL_SYNC_PATH, SYNC_BASE_PATH } from "../constants";
import { addSyncLog } from "../logs";
import type { SyncProgressTracker } from "../progressTracker";
import { selectUploadCandidates } from "./selectUploadCandidates";
import {
	completeUpload,
	handleUploadError,
	uploadInBatches,
} from "./uploadInBatches";

/**
 * Step 6: Upload new files not present in remote manifest
 * Uses parallel batch processing for performance
 */
export async function uploadNewFiles(
	localManifest: any,
	remoteManifest: any,
	localPath = LOCAL_SYNC_PATH,
	remotePath = SYNC_BASE_PATH,
	progressTracker: Pick<SyncProgressTracker, "updateProgress"> | null = null,
) {
	const start = performance.now();
	addSyncLog("Step 6: Uploading new files...", "info");

	try {
		const toUpload = selectUploadCandidates(
			localManifest,
			remoteManifest,
			(localFile, remoteMap) => !remoteMap.has(localFile.path),
		);

		if (toUpload.length === 0) {
			addSyncLog("✓ No new files to upload", "info");
			return {
				manifest: remoteManifest,
				hasChanges: false,
				complete: true,
				counts: { attempted: 0, succeeded: 0, failed: 0 },
			};
		}

		addSyncLog(`Uploading ${toUpload.length} new file(s)...`, "info");

		const updates = await uploadInBatches({
			files: toUpload,
			operation: "uploadNewFiles",
			localPath,
			remotePath,
			progressTracker,
			logLabel: " new",
		});

		// Keep the version that was already generated locally
		const validUpdates = updates.filter((f) => f && f.path);
		const updatedManifest = [...remoteManifest, ...validUpdates];

		return completeUpload({
			manifest: updatedManifest,
			toUpload,
			updates,
			start,
			fileLabel: "new file(s)",
		});
	} catch (err: any) {
		return handleUploadError({
			error: err,
			manifest: remoteManifest,
			step: "new files",
			readOnlyMessage: "Skipping new files upload (read-only access)",
		});
	}
}
