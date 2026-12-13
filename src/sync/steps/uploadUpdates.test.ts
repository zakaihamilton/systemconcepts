import storage from "@util/storage/storage";
import { writeCompressedFile } from "../bundle";
import { addSyncLog } from "../logs";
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
import { uploadUpdates } from "./uploadUpdates";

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

describe("uploadUpdates", () => {
	beforeEach(() => {
		resetUploadTestSetup();
	});

	it("uploads local files whose version is newer than remote as compressed JSON", async () => {
		asMock(storage.readFile).mockResolvedValue('{"a":1}');

		const localManifest = [{ path: "/alpha.json", version: "2" }];
		const remoteManifest = [{ path: "/alpha.json", version: "1" }];

		const result = await uploadUpdates(localManifest, remoteManifest);

		expect(writeCompressedFile).toHaveBeenCalledWith(
			"/aws/sync/alpha.json.gz",
			{ a: 1 },
			expect.any(Set),
		);
		expect(result.hasChanges).toBe(true);
		expect(result.complete).toBe(true);
		expect(result.manifest[0].version).toBe("2");
	});

	it("uploads binary files directly without JSON parsing", async () => {
		asMock(storage.readFile).mockResolvedValue("YmluYXJ5");

		const localManifest = [{ path: "/photo.png", version: "2" }];
		const remoteManifest = [{ path: "/photo.png", version: "1" }];

		await uploadUpdates(localManifest, remoteManifest);

		expect(storage.writeFile).toHaveBeenCalledWith(
			"/aws/sync/photo.png",
			"YmluYXJ5",
		);
		expect(writeCompressedFile).not.toHaveBeenCalled();
	});

	it("does nothing when there is nothing newer to upload", async () => {
		const remoteManifest = [{ path: "/alpha.json", version: "2" }];
		const result = await uploadUpdates(
			[{ path: "/alpha.json", version: "2" }],
			remoteManifest,
		);

		expectNoUploadChanges(result, remoteManifest);
	});

	it("skips locally deleted files and files with no remote counterpart", async () => {
		const localManifest = [
			{ path: "/deleted.json", version: "5", deleted: true },
			{ path: "/new.json", version: "1" },
		];
		const result = await uploadUpdates(localManifest, []);

		expect(result.hasChanges).toBe(false);
		expect(storage.readFile).not.toHaveBeenCalled();
	});

	it("skips a file whose local content cannot be read", async () => {
		await expectUnreadableUpload(() =>
			uploadUpdates(
				[{ path: "/alpha.json", version: "2" }],
				[{ path: "/alpha.json", version: "1" }],
			),
		);
	});

	it("logs and skips a file when the upload throws", async () => {
		const result = await uploadAfterNetworkFailure(() =>
			uploadUpdates(
				[{ path: "/alpha.json", version: "2" }],
				[{ path: "/alpha.json", version: "1" }],
			),
		);

		expect(result.counts.failed).toBe(1);
		expect(addSyncLog).toHaveBeenCalledWith(
			"Failed to upload: /alpha.json",
			"error",
		);
	});

	it("reports progress via an injected progress tracker", async () => {
		await expectUploadProgress(
			(progressTracker) =>
				uploadUpdates(
					[{ path: "/alpha.json", version: "2" }],
					[{ path: "/alpha.json", version: "1" }],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"uploadUpdates",
		);
	});

	it("stops uploading once a stop is requested mid-batch", async () => {
		const localManifest = createBatchManifest("2");
		const remoteManifest = localManifest.map((f) => ({ ...f, version: "1" }));
		await expectStoppedUpload(() =>
			uploadUpdates(localManifest, remoteManifest),
		);
	});

	// Per-file failures are swallowed inside uploadFile's own try/catch, so the
	// outer 403/ACCESS_DENIED handling can only be exercised via a failure in the
	// surrounding orchestration code (e.g. the injected progress tracker).
	it("warns a visitor role about restricted write access on a 403", async () => {
		const remoteManifest = [{ path: "/alpha.json", version: "1" }];
		await expectVisitorWriteDenied(
			(progressTracker) =>
				uploadUpdates(
					[{ path: "/alpha.json", version: "2" }],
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
				uploadUpdates(
					[{ path: "/alpha.json", version: "2" }],
					[{ path: "/alpha.json", version: "1" }],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"Skipping updates upload (read-only access)",
		);
	});

	it("rethrows an unrelated error after logging it", async () => {
		await expectUnrelatedUploadError(
			(progressTracker) =>
				uploadUpdates(
					[{ path: "/alpha.json", version: "2" }],
					[{ path: "/alpha.json", version: "1" }],
					"local/sync",
					"aws/sync",
					progressTracker,
				),
			"Upload updates failed",
		);
	});

	it("treats a missing remote manifest as empty", async () => {
		const result = await uploadUpdates(
			[{ path: "/alpha.json", version: "2" }],
			null,
		);
		expect(result.hasChanges).toBe(false);
		expect(result.manifest).toBeNull();
	});
});
