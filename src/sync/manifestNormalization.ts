export function normalizeManifestEntries(
	manifest: any,
	shouldSkip: (entry: any) => boolean = () => false,
) {
	if (!manifest || !Array.isArray(manifest)) return [];
	const pathMap = new Map<any, any>();
	for (const entry of manifest) {
		if (shouldSkip(entry)) continue;
		const path = normalizePath(entry.path);
		const normalizedEntry = { ...entry, path };
		const version = parseInt(entry.version) || 0;
		const existing = pathMap.get(path);
		if (!existing || version > (parseInt(existing.version) || 0)) {
			pathMap.set(path, normalizedEntry);
		}
	}
	return Array.from(pathMap.values());
}

function normalizePath(path: any) {
	if (!path) return path;
	return path.startsWith("/") ? path : `/${path}`;
}
