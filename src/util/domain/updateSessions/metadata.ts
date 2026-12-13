import { LOCAL_SYNC_PATH } from "@sync/constants";
import { logger as structuredLogger } from "@util/api/logger";
import { readBinary } from "@util/data/binary";
import { makePath } from "@util/data/path";
import storage from "@util/storage/storage";
import JSZip from "jszip";
import {
	getZipTextEntryId,
	normalizeTags,
	parseSessionMetadataJSON,
	parseSummariesMarkdown,
} from "./metadataParser";

async function loadFromCache(
	property: any,
	name: any,
	year: any,
	isMerged: any,
	isBundled: any,
	loader: any,
	isLoaded: any,
) {
	try {
		if (isBundled) {
			const bundlePath = makePath(LOCAL_SYNC_PATH, "bundle.json");
			if (await storage.exists(bundlePath)) {
				const content = await storage.readFile(bundlePath);
				const data = JSON.parse(content);
				loader(data);
			}
		}

		if (!isLoaded() && isMerged) {
			const mergedPath = makePath(LOCAL_SYNC_PATH, `${name}.json`);
			if (await storage.exists(mergedPath)) {
				const content = await storage.readFile(mergedPath);
				const data = JSON.parse(content);
				loader(data);
			}
		}

		if (!isLoaded()) {
			const localYearPath = makePath(
				LOCAL_SYNC_PATH,
				name,
				`${year.name}.json`,
			);
			if (await storage.exists(localYearPath)) {
				const content = await storage.readFile(localYearPath);
				const data = JSON.parse(content);
				loader(data);
			}
		}
	} catch (err: any) {
		structuredLogger.warn(`[Sync] Failed to read cache for ${property}`, err);
	}
}

async function loadCachedMetadata(
	property: string,
	year: any,
	name: any,
	isMerged: any,
	isBundled: any,
) {
	const metadataMap: Record<string, any> = Object.create(null);
	let loaded = false;
	const metadataLoader = (data: any) => {
		if (!Array.isArray(data?.sessions)) return;
		for (const session of data.sessions) {
			if (!session?.[property]) continue;
			let value = session[property];
			const hasValue = Array.isArray(value) ? value.length > 0 : value;
			if (!hasValue) continue;
			if (property === "tags" && Array.isArray(value)) {
				value = normalizeTags(value);
			}
			metadataMap[session.id] = value;
			if (!session.name) continue;
			metadataMap[session.name] = value;
			if (session.name.startsWith(year.name)) loaded = true;
		}
	};
	await loadFromCache(
		property,
		name,
		year,
		isMerged,
		isBundled,
		metadataLoader,
		() => loaded,
	);
	return { metadataMap, loaded };
}

async function loadCacheState(
	property: string,
	year: any,
	name: any,
	isMerged: any,
	isBundled: any,
	forceUpdate: boolean,
) {
	if (forceUpdate) {
		return {
			metadataMap: Object.create(null),
			updateLocalMetadata: true,
		};
	}
	const cache = await loadCachedMetadata(
		property,
		year,
		name,
		isMerged,
		isBundled,
	);
	return {
		metadataMap: cache.metadataMap,
		updateLocalMetadata: !cache.loaded,
	};
}

async function loadMetadata(
	property: any,
	extension: any,
	year: any,
	name: any,
	path: any,
	forceUpdate: any,
	isMerged: any,
	isBundled: any,
) {
	const cache = await loadCacheState(
		property,
		year,
		name,
		isMerged,
		isBundled,
		forceUpdate,
	);
	const sessionMetadataMap = cache.metadataMap;
	const { updateLocalMetadata } = cache;

	if (updateLocalMetadata) {
		const metadataFileName = `${year.name}${extension}`;
		const metadataRemotePath = makePath(path, metadataFileName);
		if (await storage.exists(metadataRemotePath)) {
			try {
				const content = await storage.readFile(metadataRemotePath);
				Object.assign(
					sessionMetadataMap,
					parseSessionMetadataJSON(content, property),
				);
			} catch (err: any) {
				structuredLogger.error(
					`[Sync] Error reading ${property} file ${metadataRemotePath}:`,
					err,
				);
				throw err;
			}
		}
	}
	return sessionMetadataMap;
}

export async function loadTags(
	year: any,
	name: any,
	path: any,
	forceUpdate: any,
	isMerged: any,
	isBundled: any,
) {
	return loadMetadata(
		"tags",
		".tags",
		year,
		name,
		path,
		forceUpdate,
		isMerged,
		isBundled,
	);
}

export async function loadDurations(
	year: any,
	name: any,
	path: any,
	forceUpdate: any,
	isMerged: any,
	isBundled: any,
) {
	return loadMetadata(
		"duration",
		".duration",
		year,
		name,
		path,
		forceUpdate,
		isMerged,
		isBundled,
	);
}

export async function loadSummaries(
	year: any,
	name: any,
	path: any,
	forceUpdate: any,
	isMerged: any,
	isBundled: any,
) {
	const property = "summaryText";
	const cache = await loadCacheState(
		property,
		year,
		name,
		isMerged,
		isBundled,
		forceUpdate,
	);
	const sessionMetadataMap = cache.metadataMap;
	const { updateLocalMetadata } = cache;

	if (updateLocalMetadata) {
		const metadataFileName = `${year.name}.md`;
		const metadataRemotePath = makePath(path, metadataFileName);
		if (await storage.exists(metadataRemotePath)) {
			try {
				const content = await storage.readFile(metadataRemotePath);
				Object.assign(sessionMetadataMap, parseSummariesMarkdown(content));
			} catch (err: any) {
				structuredLogger.error(
					`[Sync] Error reading ${property} file ${metadataRemotePath}:`,
					err,
				);
				throw err;
			}
		}
	}
	return sessionMetadataMap;
}

export async function loadTranscriptions(
	year: any,
	name: any,
	path: any,
	forceUpdate: any,
	isMerged: any,
	isBundled: any,
) {
	const property = "transcription";
	const cache = await loadCacheState(
		property,
		year,
		name,
		isMerged,
		isBundled,
		forceUpdate,
	);
	const sessionMetadataMap = cache.metadataMap;
	const { updateLocalMetadata } = cache;

	if (updateLocalMetadata) {
		const metadataFileName = `${year.name}.zip`;
		const metadataRemotePath = makePath(path, metadataFileName);
		if (await storage.exists(metadataRemotePath)) {
			try {
				const blob = await readBinary(metadataRemotePath);
				if (blob) {
					const zip = new JSZip();
					await zip.loadAsync(blob);

					zip.forEach((relativePath, zipEntry) => {
						const id = !zipEntry.dir && getZipTextEntryId(relativePath);
						if (id) {
							// Extract the session ID from the filename
							// Format is usually: "YYYY-MM-DD Title.txt" or just the session ID
							sessionMetadataMap[id] = true;
						}
					});
				}
			} catch (err: any) {
				structuredLogger.error(
					`[Sync Transcription] Error reading ${property} file ${metadataRemotePath}:`,
					err,
				);
				// Don't throw, as the zip might simply not exist yet or be corrupted,
				// but we should still allow sync to continue
			}
		}
	}
	return sessionMetadataMap;
}
