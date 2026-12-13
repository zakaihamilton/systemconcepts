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
