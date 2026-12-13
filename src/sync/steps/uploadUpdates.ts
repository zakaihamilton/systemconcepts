import { logger as structuredLogger } from "@util/api/logger";
import Cookies from "js-cookie";
import { LOCAL_SYNC_PATH, SYNC_BASE_PATH } from "../constants";
import { addSyncLog } from "../logs";
import { applyManifestUpdates } from "../manifest";
import type { SyncProgressTracker } from "../progressTracker";
import { SyncActiveStore } from "../syncState";
import { selectUploadCandidates } from "./selectUploadCandidates";
import { uploadInBatches } from "./uploadInBatches";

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

		const duration = ((performance.now() - start) / 1000).toFixed(1);
		addSyncLog(
			`✓ Uploaded ${updates.length} update(s) in ${duration}s`,
			updates.length > 0 ? "success" : "info",
		);

		return {
			manifest: updatedManifest,
			hasChanges: updates.length > 0,
			complete:
				updates.length === toUpload.length &&
				!SyncActiveStore.getRawState().stopping,
			counts: {
				attempted: toUpload.length,
				succeeded: updates.length,
				failed: toUpload.length - updates.length,
			},
		};
	} catch (err: any) {
		if (
			err.status === 403 ||
			err === 403 ||
			err.message?.includes("ACCESS_DENIED")
		) {
			const role = Cookies.get("role");
			if (role === "visitor") {
				addSyncLog(
					"Visitor access restricted. Please contact Administrator for write access.",
					"warning",
				);
			} else {
				addSyncLog("Skipping updates upload (read-only access)", "warning");
			}
			return {
				manifest: remoteManifest,
				hasChanges: false,
				complete: false,
				counts: { attempted: 0, succeeded: 0, failed: 1 },
			};
		}
		structuredLogger.error("[Sync] Upload updates failed:", err);
		addSyncLog(`Upload updates failed: ${err.message}`, "error");
		throw err;
	}
}
