import { logger as structuredLogger } from "@util/api/logger";
import { makePath } from "@util/data/path";
import storage from "@util/storage/storage";
import { readCompressedFile, writeCompressedFile } from "./bundle";
import { FILES_MANIFEST } from "./constants";
import { lockMutex } from "./mutex";
import { readFileIfExists } from "./storageReads";

export function normalizeManifestEntries(manifest: any) {
	if (manifest && !Array.isArray(manifest)) {
		structuredLogger.debug(
			"[Sync] Converting legacy dictionary manifest to array format",
		);
		return Object.entries(manifest).map(([path, info]) => ({
			path,
			...(info as Record<string, any>),
		}));
	}
	return manifest;
}

/**
 * Helper to update manifest after file transfer
 */
export async function updateManifestEntry(manifestPath: any, entry: any) {
	let manifest: any[] = [];
	if (manifestPath.endsWith(".gz")) {
		manifest = (await readCompressedFile(manifestPath, { strict: true })) || [];
	} else {
		const content = await readFileIfExists(storage, manifestPath);
		if (content) {
			try {
				manifest = JSON.parse(content);
			} catch (e: any) {
				structuredLogger.error("[Sync] Failed to parse manifest:", e);
				manifest = [];
			}
		}
	}

	manifest = normalizeManifestEntries(manifest);

	// Check if entry exists
	const index = manifest.findIndex((f: any) => f.path === entry.path);
	if (index !== -1) {
		manifest[index] = entry;
	} else {
		manifest.push(entry);
	}

	if (manifestPath.endsWith(".gz")) {
		await writeCompressedFile(manifestPath, manifest);
	} else {
		await storage.writeFile(manifestPath, JSON.stringify(manifest, null, 4));
	}
	return manifest;
}

/**
 * Apply multiple manifest updates in a single write operation
 * More efficient than calling updateManifestEntry multiple times
 */
export async function applyManifestUpdates(baseManifest: any, updates: any) {
	if (!updates || updates.length === 0) return baseManifest;

	const manifest = Array.isArray(baseManifest) ? [...baseManifest] : [];
	const pathMap = new Map(manifest.map((f, i) => [f.path, i]));

	for (const update of updates) {
		const index = pathMap.get(update.path);
		if (index !== undefined) {
			manifest[index] = update;
		} else {
			manifest.push(update);
			pathMap.set(update.path, manifest.length - 1);
		}
	}

	return manifest;
}

export async function writeLocalManifest(localPath: string, manifest: any) {
	const manifestPath = makePath(localPath, FILES_MANIFEST);
	const unlock = await lockMutex({ id: manifestPath });
	try {
		await storage.writeFile(manifestPath, JSON.stringify(manifest, null, 4));
	} finally {
		unlock();
	}
}
