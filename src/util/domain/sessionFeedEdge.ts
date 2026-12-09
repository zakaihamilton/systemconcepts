import { logger as structuredLogger } from "@util/api/logger";
import {
	createRssMediaUrl,
	createRssTranscriptArchiveUrl,
} from "@util/api/rssMediaToken";
/**
 * Edge-compatible session feed utilities.
 * Mirrors the API of sessionFeed.js but uses only Web Platform APIs:
 *   - downloadDataEdge() instead of downloadData() (no @aws-sdk)
 *   - TextEncoder/btoa instead of Buffer
 *   - No metadataInfo / HeadObject calls
 *
 * Only export what is needed by the Edge RSS route.
 * All other callers should continue to use sessionFeed.js.
 */

import { downloadDataEdge } from "@util/storage/awsFetch";
import pako from "pako";
import {
	getSessionsFromManifest,
	getStandaloneTranscriptPath,
	normalizeProxyPath,
} from "./sessionFeedShared";

export { sortSessions } from "./sessionFeedShared";

const MANIFEST_PATH = "sync/files.json.gz";
const CACHE_TTL_MS = 5 * 60 * 1000;
const decoder = new TextDecoder("utf-8");
const cache = new Map<any, any>();

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function decodeData(data: any) {
	try {
		return decoder.decode(pako.inflate(data));
	} catch (_err: any) {
		// Not gzip-compressed — decode raw bytes as UTF-8
		return decoder.decode(
			data instanceof Uint8Array ? data : new Uint8Array(data),
		);
	}
}

async function getJsonFile(path: any) {
	const now = Date.now();
	const cached = cache.get(path);
	if (cached && cached.expiresAt > now) return cached.promise;

	const promise = downloadDataEdge({ path, binary: true }).then((data) =>
		JSON.parse(decodeData(data)),
	);
	cache.set(path, { expiresAt: now + CACHE_TTL_MS, promise });

	try {
		return await promise;
	} catch (err: any) {
		cache.delete(path);
		throw err;
	}
}

// ---------------------------------------------------------------------------
// Public exports
// ---------------------------------------------------------------------------

export async function loadManifest() {
	return getJsonFile(MANIFEST_PATH);
}

export async function getSessions({ group }: any = {}) {
	return getSessionsFromManifest(
		await loadManifest(),
		group,
		getJsonFile,
		(file, error) => {
			structuredLogger.error(
				`[SessionsEdge] Error loading ${file.path}:`,
				error,
			);
		},
	);
}

export async function getSProxyUrl(path: any, baseUrl: any) {
	if (!path) return null;
	const cleanPath = normalizeProxyPath(path);
	const ext = path.split(".").pop() || "bin";
	return createRssMediaUrl({
		baseUrl,
		route: "media",
		path: cleanPath,
		extension: `.${ext}`,
	});
}

/**
 * Fast transcript URL resolver for the RSS feed.
 * Resolves the best available transcript path from session metadata
 * WITHOUT issuing any S3 HeadObject calls.
 */
export async function getTranscriptProxyUrlFast(session: any, baseUrl: any) {
	if (!session) return null;

	// Prefer explicitly declared paths (highest confidence)
	const explicit =
		session.subtitles?.path ||
		session.transcriptPath ||
		getStandaloneTranscriptPath(session);
	if (explicit) {
		return getSProxyUrl(normalizeProxyPath(explicit), baseUrl);
	}

	// Transcription metadata can come from a year-level ZIP even when there is
	// no standalone .txt object under the session directory.
	if (session.transcription) {
		const group = session.group;
		const year = String(session.year || "");
		const id = session.id;
		const zipPath =
			typeof group === "string" &&
			/^[^./\\][^/\\]*$/.test(group) &&
			!group.includes("..") &&
			/^\d{4}$/.test(year)
				? `sessions/${group}/${year}.zip`
				: null;
		const fileName =
			typeof id === "string" && id.length > 0 && !/[\/\\\0\n]/.test(id)
				? `${id}.txt`
				: null;
		if (zipPath && fileName) {
			return createRssTranscriptArchiveUrl({ baseUrl, zipPath, fileName });
		}
	}

	return null;
}
