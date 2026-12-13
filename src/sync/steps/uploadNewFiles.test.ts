import storage from "@util/storage/storage";
import { writeCompressedFile } from "../bundle";
import { addSyncLog } from "../logs";
import { uploadNewFiles } from "./uploadNewFiles";
import {
	createBatchManifest,
	expectNoUploadChanges,
	expectReadOnlyUploadSkipped,
	expectStoppedUpload,
	expectUnreadableUpload,
	expectUnrelatedUploadError,
	expectUploadProgress,
	expectVisitorWriteDenied,
	resetUploadTestSetup,
	uploadAfterNetworkFailure,
} from "./uploadTestSetup";

jest.mock("@util/storage/storage", () => ({
	__esModule: true,
	default: {
		readFile: jest.fn(),
		createFolderPath: jest.fn(),
		writeFile: jest.fn(),
	},
}));

jest.mock("../bundle", () => ({ writeCompressedFile: jest.fn() }));
jest.mock("../logs", () => ({ addSyncLog: jest.fn() }));
jest.mock("js-cookie", () => ({
	__esModule: true,
	default: { get: jest.fn() },
}));

describe("uploadNewFiles", () => {
	beforeEach(() => {
		resetUploadTestSetup();
	});

	it("uploads local files that are absent from the remote manifest", async () => {
		asMock(storage.readFile).mockResolvedValue('{"a":1}');

		const localManifest = [{ path: "/new.json", version: "1" }];
		const result = await uploadNewFiles(localManifest, []);

		expect(writeCompressedFile).toHaveBeenCalledWith(
			"/aws/sync/new.json.gz",
			{ a: 1 },
			expect.any(Set),
		);
		expect(result.hasChanges).toBe(true);
		expect(result.complete).toBe(true);
		expect(result.manifest).toEqual([{ path: "/new.json", version: "1" }]);
	});

	it("uploads new binary files directly, without JSON parsing", async () => {
		asMock(storage.readFile).mockResolvedValue("YmluYXJ5");

		await uploadNewFiles([{ path: "/photo.png", version: "1" }], []);

		expect(storage.writeFile).toHaveBeenCalledWith(
			"/aws/sync/photo.png",
			"YmluYXJ5",
		);
		expect(writeCompressedFile).not.toHaveBeenCalled();
	});

	it("does nothing when every local file already exists remotely", async () => {
		const remoteManifest = [{ path: "/existing.json", version: "1" }];
		const result = await uploadNewFiles(
			[{ path: "/existing.json", version: "1" }],
			remoteManifest,
		);

		expectNoUploadChanges(result, remoteManifest);
	});

	it("skips locally deleted files even if absent from remote", async () => {
		const result = await uploadNewFiles(
			[{ path: "/deleted.json", version: "1", deleted: true }],
			[],
		);

		expect(result.hasChanges).toBe(false);
		expect(storage.readFile).not.toHaveBeenCalled();
	});

	it("skips a file whose local content cannot be read", async () => {
		await expectUnreadableUpload(() =>
			uploadNewFiles([{ path: "/new.json", version: "1" }], []),
		);
	});

	it("logs and skips a file when the upload throws", async () => {
		const result = await uploadAfterNetworkFailure(() =>
			uploadNewFiles([{ path: "/new.json", version: "1" }], []),
		);

		expect(result.counts.failed).toBe(1);
		expect(addSyncLog).toHaveBeenCalledWith(
			"Failed to upload new: /new.json",
			"error",
		);
	});

	it("reports progress via an injected progress tracker", async () => {
		await expectUploadProgress(
			(progressTracker) =>
				uploadNewFiles(
					[{ path: "/new.json", version: "1" }],
					[],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"uploadNewFiles",
		);
	});

	it("stops uploading once a stop is requested mid-batch", async () => {
		const localManifest = createBatchManifest("1");
		await expectStoppedUpload(() => uploadNewFiles(localManifest, []));
	});

	it("warns a visitor role about restricted write access on a 403", async () => {
		const remoteManifest: any = [];
		await expectVisitorWriteDenied(
			(progressTracker) =>
				uploadNewFiles(
					[{ path: "/new.json", version: "1" }],
					remoteManifest,
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			remoteManifest,
		);
	});

	it("skips uploads quietly for a non-visitor role on ACCESS_DENIED", async () => {
		await expectReadOnlyUploadSkipped(
			(progressTracker) =>
				uploadNewFiles(
					[{ path: "/new.json", version: "1" }],
					[],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"Skipping new files upload (read-only access)",
		);
	});

	it("rethrows an unrelated error after logging it", async () => {
		await expectUnrelatedUploadError(
			(progressTracker) =>
				uploadNewFiles(
					[{ path: "/new.json", version: "1" }],
					[],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"Upload new files failed",
		);
	});

	it("treats a missing remote manifest as empty", async () => {
		const result = await uploadNewFiles([], null);
		expect(result.hasChanges).toBe(false);
		expect(result.manifest).toBeNull();
	});
});
