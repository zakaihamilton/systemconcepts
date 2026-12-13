import { LOCAL_SYNC_PATH } from "@sync/constants";
import { addSyncLog } from "@sync/sync";
import { logger as structuredLogger } from "@util/api/logger";
import { makePath } from "@util/data/path";
import storage from "@util/storage/storage";

async function deleteLocalYearFiles(
	name: any,
	groupType: "bundled" | "merged",
	logSuccess = false,
) {
	const localYearsPath = makePath(LOCAL_SYNC_PATH, name);

	try {
		if (await storage.exists(localYearsPath)) {
			structuredLogger.debug(
				`[Sync] Deleting local split files for ${groupType} group: ${name}`,
			);
			const yearFiles = await storage.getListing(localYearsPath);
			if (yearFiles && yearFiles.length > 0) {
				for (const yearFile of yearFiles) {
					if (yearFile.name.endsWith(".json")) {
						const yearFilePath = makePath(localYearsPath, yearFile.name);
						structuredLogger.debug(
							`[Sync] Deleting local year file: ${yearFilePath}`,
						);
						await storage.deleteFile(yearFilePath);
					}
				}
			}
			await storage.deleteFolder(localYearsPath);
			if (logSuccess) {
				structuredLogger.debug(
					`[Sync] Successfully deleted local split folder: ${localYearsPath}`,
				);
			}
		}
	} catch (err: any) {
		structuredLogger.error(
			`[Sync] Error deleting split files for ${name}:`,
			err,
		);
		addSyncLog(
			`[${name}] Warning: Could not delete old split files`,
			"warning",
		);
	}
	return localYearsPath;
}

export async function cleanupBundledGroup(name: any) {
	await deleteLocalYearFiles(name, "bundled");

	// Update manifests to remove deleted files
	try {
		const localManifestPath = makePath(LOCAL_SYNC_PATH, "files.json");
		if (await storage.exists(localManifestPath)) {
			const content = await storage.readFile(localManifestPath);
			const manifest = JSON.parse(content);
			const yearPathPrefix = `/${name}/`;
			const updatedManifest = manifest.filter(
				(f: any) => !f.path.startsWith(yearPathPrefix),
			);
			if (updatedManifest.length < manifest.length) {
				await storage.writeFile(
					localManifestPath,
					JSON.stringify(updatedManifest, null, 4),
				);
				structuredLogger.debug(
					`[Sync] Removed ${manifest.length - updatedManifest.length} year files from local manifest`,
				);
			}
		}
	} catch (err: any) {
		structuredLogger.error(`[Sync] Error updating manifest for ${name}:`, err);
	}

	// Cleanup: Delete merged file if exists (migration)
	const localGroupPath = makePath(LOCAL_SYNC_PATH, `${name}.json`);
	if (await storage.exists(localGroupPath)) {
		await storage.deleteFile(localGroupPath);
	}
}

export async function cleanupMergedGroup(name: any) {
	await deleteLocalYearFiles(name, "merged", true);
}
