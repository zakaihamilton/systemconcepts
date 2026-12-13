import { LOCAL_SYNC_PATH, SYNC_BASE_PATH } from "../constants";
import { addSyncLog } from "../logs";
import { applyManifestUpdates } from "../manifest";
import type { SyncProgressTracker } from "../progressTracker";
import { selectUploadCandidates } from "./selectUploadCandidates";
import {
	completeUpload,
	handleUploadError,
	uploadInBatches,
} from "./uploadInBatches";

/**
 * Step 5: Upload files that have higher version locally
 * Uses parallel batch processing for performance
 */
export async function uploadUpdates(
	localManifest: any,
	remoteManifest: any,
	localPath = LOCAL_SYNC_PATH,
	remotePath = SYNC_BASE_PATH,
	progressTracker: Pick<SyncProgressTracker, "updateProgress"> | null = null,
) {
	const start = performance.now();
	addSyncLog("Step 5: Uploading updates...", "info");

	try {
		const toUpload = selectUploadCandidates(
			localManifest,
			remoteManifest,
			(localFile, remoteMap) => {
				const remoteFile = remoteMap.get(localFile.path);
				const localVer = parseInt(localFile.version);
				const remoteVer = remoteFile ? parseInt(remoteFile.version) : 0;
				return Boolean(remoteFile && localVer > remoteVer);
			},
		);

		if (toUpload.length === 0) {
			addSyncLog("✓ No uploads needed", "info");
			return {
				manifest: remoteManifest,
				hasChanges: false,
				complete: true,
				counts: { attempted: 0, succeeded: 0, failed: 0 },
			};
		}

		addSyncLog(`Uploading ${toUpload.length} update(s)...`, "info");

		const updates = await uploadInBatches({
			files: toUpload,
			operation: "uploadUpdates",
			localPath,
			remotePath,
			progressTracker,
			logLabel: "",
			lockRead: true,
		});

		// Apply all updates to remote manifest
		const validUpdates = updates.filter((f) => f && f.path);
		const updatedManifest = await applyManifestUpdates(
			remoteManifest,
			validUpdates,
		);

		return completeUpload({
			manifest: updatedManifest,
			toUpload,
			updates,
			start,
			fileLabel: "update(s)",
		});
	} catch (err: any) {
		return handleUploadError({
			error: err,
			manifest: remoteManifest,
			step: "updates",
			readOnlyMessage: "Skipping updates upload (read-only access)",
		});
	}
}
