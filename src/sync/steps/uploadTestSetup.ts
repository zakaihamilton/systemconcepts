import storage from "@util/storage/storage";
import { writeCompressedFile } from "../bundle";
import { SyncActiveStore } from "../syncState";

export function resetUploadTestSetup() {
	jest.clearAllMocks();
	asMock(storage.createFolderPath).mockResolvedValue(undefined);
	asMock(storage.writeFile).mockResolvedValue(undefined);
	asMock(writeCompressedFile).mockResolvedValue(undefined);
	SyncActiveStore.update((state) => {
		state.stopping = false;
	});
}

export function expectNoUploadChanges(result: any, manifest: any[]) {
	expect(result).toEqual({
		manifest,
		hasChanges: false,
		complete: true,
		counts: { attempted: 0, succeeded: 0, failed: 0 },
	});
	expect(storage.readFile).not.toHaveBeenCalled();
}

export async function expectUnreadableUpload(
	upload: () => Promise<{ hasChanges: boolean; counts: { failed: number } }>,
) {
	asMock(storage.readFile).mockResolvedValue(null);
	const result = await upload();
	expect(result.hasChanges).toBe(false);
	expect(result.counts.failed).toBe(1);
}

export async function uploadAfterNetworkFailure(upload: () => Promise<any>) {
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	asMock(writeCompressedFile).mockRejectedValue(new Error("network failed"));
	return upload();
}
