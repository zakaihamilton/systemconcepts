export function selectUploadCandidates(
	localManifest: any[],
	remoteManifest: any[],
	needsUpload: (localFile: any, remoteMap: Map<string, any>) => boolean,
) {
	const remoteMap = new Map<string, any>(
		(remoteManifest || []).map((file: any) => [file.path, file]),
	);
	const candidates = [];
	for (const localFile of localManifest) {
		if (localFile.deleted) continue;
		if (needsUpload(localFile, remoteMap)) candidates.push(localFile);
	}
	return candidates;
}
