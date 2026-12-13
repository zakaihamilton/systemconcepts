import storage from "@util/storage/storage";
import Cookies from "js-cookie";
import { writeCompressedFile } from "../bundle";
import { addSyncLog } from "../logs";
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

export async function expectStoppedUpload(
	upload: () => Promise<{ complete: boolean }>,
) {
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	let calls = 0;
	asMock(writeCompressedFile).mockImplementation(async () => {
		calls++;
		if (calls === 1) {
			SyncActiveStore.update((state) => {
				state.stopping = true;
			});
		}
	});
	const result = await upload();
	expect(addSyncLog).toHaveBeenCalledWith("Upload stopped by user", "warning");
	expect(result.complete).toBe(false);
}

export async function expectUploadProgress(
	upload: (tracker: { updateProgress: jest.Mock }) => Promise<unknown>,
	operation: string,
) {
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	const tracker = { updateProgress: jest.fn() };
	await upload(tracker);
	expect(tracker.updateProgress).toHaveBeenCalledWith(
		operation,
		expect.objectContaining({ total: 1 }),
	);
}

export function createBatchManifest(version: string) {
	return Array.from({ length: 11 }, (_, index) => ({
		path: `/f-${index}.json`,
		version,
	}));
}

export async function expectVisitorWriteDenied(
	upload: (tracker: { updateProgress: jest.Mock }) => Promise<any>,
	manifest: any[],
) {
	asMock(Cookies.get).mockReturnValue("visitor");
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	const tracker = {
		updateProgress: jest.fn(() => {
			throw { status: 403 };
		}),
	};
	const result = await upload(tracker);
	expect(result).toEqual({
		manifest,
		hasChanges: false,
		complete: false,
		counts: { attempted: 0, succeeded: 0, failed: 1 },
	});
	expect(addSyncLog).toHaveBeenCalledWith(
		expect.stringContaining("Visitor access restricted"),
		"warning",
	);
}

export async function expectReadOnlyUploadSkipped(
	upload: (tracker: { updateProgress: jest.Mock }) => Promise<unknown>,
	message: string,
) {
	asMock(Cookies.get).mockReturnValue("student");
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	const tracker = {
		updateProgress: jest.fn(() => {
			throw new Error("ACCESS_DENIED");
		}),
	};
	await upload(tracker);
	expect(addSyncLog).toHaveBeenCalledWith(message, "warning");
}

export async function expectUnrelatedUploadError(
	upload: (tracker: { updateProgress: jest.Mock }) => Promise<unknown>,
	message: string,
) {
	asMock(storage.readFile).mockResolvedValue('{"a":1}');
	const tracker = {
		updateProgress: jest.fn(() => {
			throw new Error("disk exploded");
		}),
	};
	await expect(upload(tracker)).rejects.toThrow("disk exploded");
	expect(addSyncLog).toHaveBeenCalledWith(
		expect.stringContaining(message),
		"error",
	);
}
