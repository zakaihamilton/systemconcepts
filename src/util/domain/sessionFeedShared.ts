import pLimit from "@util/data/p-limit";

type JsonFileLoader = (path: string) => Promise<any>;
type FileErrorHandler = (file: any, error: unknown) => void;

function matchesGroup(filePath: any, group: any) {
	if (!group) return true;
	const lowerGroup = group.toLowerCase().trim();
	const lowerPath = filePath.toLowerCase();
	return (
		filePath === "/bundle.json" ||
		lowerPath === `/${lowerGroup}.json` ||
		lowerPath.startsWith(`/${lowerGroup}/`)
	);
}

export async function getSessionsFromManifest(
	manifest: any,
	group: any,
	getJsonFile: JsonFileLoader,
	onFileError: FileErrorHandler,
) {
	const files = manifest.filter(
		(file: any) =>
			file.path &&
			file.path.endsWith(".json") &&
			file.path !== "/files.json" &&
			matchesGroup(file.path, group),
	);

	const limit = pLimit(25);
	const sessionLists = await Promise.all(
		files.map((file: any) =>
			limit(async () => {
				try {
					const s3Path = `sync${file.path.startsWith("/") ? "" : "/"}${file.path}.gz`;
					const data = await getJsonFile(s3Path);
					return data.sessions || [];
				} catch (error) {
					onFileError(file, error);
					return [];
				}
			}),
		),
	);

	const sessionMap = new Map<any, any>();
	for (const session of sessionLists.flat()) {
		const key = `${(session.group || "").toLowerCase().trim()}_${session.id}`;
		if (!sessionMap.has(key)) sessionMap.set(key, session);
	}

	const sessions = Array.from(sessionMap.values());
	if (group) {
		const lowerGroup = group.toLowerCase().trim();
		return sessions.filter(
			(session) => (session.group || "").toLowerCase().trim() === lowerGroup,
		);
	}
	return sessions;
}

export function sortSessions(sessions: any) {
	return sessions.sort((a: any, b: any) => {
		const dateA = String(a.date || "").substring(0, 10);
		const dateB = String(b.date || "").substring(0, 10);
		if (dateB > dateA) return 1;
		if (dateB < dateA) return -1;

		const groupDiff = (a.group || "")
			.toLowerCase()
			.localeCompare((b.group || "").toLowerCase());
		if (groupDiff !== 0) return groupDiff;

		return (a.name || "").localeCompare(b.name || "");
	});
}

export function normalizeProxyPath(path: any) {
	return path.replace(/^\//, "").replace(/^aws\//, "");
}

export function getMediaPath(session: any) {
	if (session.audio?.path) return session.audio.path;
	if (session.video?.path) return session.video.path;

	const resolutions = session.resolutions || {};
	for (const resolution of Object.keys(resolutions)) {
		if (resolutions[resolution]?.path) {
			return resolutions[resolution].path;
		}
	}
	return null;
}

export function getStandaloneTranscriptPath(session: any) {
	const expectedName = `${session.id}.txt`;
	const transcriptName = (session.files || []).find(
		(file: any) => file === expectedName,
	);
	if (!transcriptName) return null;

	const mediaPath = getMediaPath(session);
	if (mediaPath?.includes("/")) {
		const folder = mediaPath.substring(0, mediaPath.lastIndexOf("/"));
		return `${folder}/${transcriptName}`;
	}
	return `wasabi/${session.group}/${session.year}/${transcriptName}`;
}

export function resolveFastTranscriptProxyUrl(
	session: any,
	baseUrl: any,
	createProxyUrl: (path: string, baseUrl: any) => any,
	resolveFallback: (session: any, baseUrl: any) => any,
) {
	if (!session) return null;
	const explicit =
		session.subtitles?.path ||
		session.transcriptPath ||
		getStandaloneTranscriptPath(session);
	if (explicit) {
		return createProxyUrl(normalizeProxyPath(explicit), baseUrl);
	}
	return resolveFallback(session, baseUrl);
}

export async function getCachedJsonFile(
	cache: Map<any, any>,
	path: any,
	ttl: number,
	download: (path: any) => Promise<any>,
	decode: (data: any) => string,
) {
	const now = Date.now();
	const cached = cache.get(path);
	if (cached && cached.expiresAt > now) return cached.promise;

	const promise = download(path).then((data) => JSON.parse(decode(data)));
	cache.set(path, { expiresAt: now + ttl, promise });

	try {
		return await promise;
	} catch (error) {
		cache.delete(path);
		throw error;
	}
}
