import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
	testCommonStorageListResults,
	testHandleRequestReadOperations,
	testMissingMetadataFallbacks,
	testRepeatedContinuationToken,
} from "@util/storage/handleRequestReadTests";
import {
	downloadData,
	getDownloadUrl,
	getWasabi,
	handleRequest,
	list,
	metadataInfo,
} from "@util/storage/wasabi";

jest.mock("@aws-sdk/client-s3", () => ({
	S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
	GetObjectCommand: jest.fn().mockImplementation((params) => ({
		commandName: "GetObjectCommand",
		...params,
	})),
	HeadObjectCommand: jest.fn().mockImplementation((params) => ({
		commandName: "HeadObjectCommand",
		...params,
	})),
	ListObjectsV2Command: jest.fn().mockImplementation((params) => ({
		commandName: "ListObjectsV2Command",
		...params,
	})),
}));
jest.mock("@aws-sdk/s3-request-presigner", () => ({
	getSignedUrl: jest.fn(),
}));

const originalEnv = process.env;
let sendMock: any;

beforeEach(async () => {
	jest.clearAllMocks();
	process.env = {
		...originalEnv,
		WASABI_URL:
			"https://access-key:secret-key@s3.wasabisys.com/my-bucket?region=us-east-2",
	};
	const { client } = await getWasabi();
	sendMock = client.send;
	asMock(sendMock).mockReset();
});

afterAll(() => {
	process.env = originalEnv;
});

describe("getWasabi", () => {
	it("parses bucket, region, and credentials from the WASABI_URL", async () => {
		let freshGetWasabi;
		jest.isolateModules(() => {
			freshGetWasabi = require("@util/storage/wasabi").getWasabi;
		});

		const { bucket } = await freshGetWasabi();

		expect(bucket).toBe("my-bucket");
		expect(S3Client).toHaveBeenCalledWith(
			expect.objectContaining({
				endpoint: "https://s3.wasabisys.com",
				region: "us-east-2",
				forcePathStyle: true,
				credentials: {
					accessKeyId: "access-key",
					secretAccessKey: "secret-key",
				},
			}),
		);
	});

	it("defaults to us-east-1 when no region is specified", async () => {
		process.env.WASABI_URL =
			"https://access-key:secret-key@s3.wasabisys.com/my-bucket";
		let freshGetWasabi;
		jest.isolateModules(() => {
			freshGetWasabi = require("@util/storage/wasabi").getWasabi;
		});

		await freshGetWasabi();

		expect(S3Client).toHaveBeenCalledWith(
			expect.objectContaining({ region: "us-east-1" }),
		);
	});

	it("releases the wasabi mutex when client initialization fails", async () => {
		delete process.env.WASABI_URL;
		let freshGetWasabi;
		jest.isolateModules(() => {
			freshGetWasabi = require("@util/storage/wasabi").getWasabi;
		});

		await expect(freshGetWasabi()).rejects.toThrow("WASABI_URL not defined");

		process.env.WASABI_URL =
			"https://access-key:secret-key@s3.wasabisys.com/my-bucket?region=us-east-2";
		await expect(freshGetWasabi()).resolves.toEqual(
			expect.objectContaining({
				bucket: "my-bucket",
				client: expect.any(Object),
			}),
		);
	});

	it("caches the client across calls", async () => {
		const first = await getWasabi();
		const second = await getWasabi();

		expect(first.client).toBe(second.client);
	});
});

describe("getDownloadUrl", () => {
	it("validates the path and returns a signed url", async () => {
		asMock(getSignedUrl).mockResolvedValue("https://signed.example/file.txt");

		const url = await getDownloadUrl({ path: "/sessions/file.txt" });

		expect(url).toBe("https://signed.example/file.txt");
		expect(GetObjectCommand).toHaveBeenCalledWith(
			expect.objectContaining({ Key: "sessions/file.txt" }),
		);
	});

	it("rejects traversal attempts", async () => {
		await expect(getDownloadUrl({ path: "../secret" })).rejects.toThrow(
			"ACCESS_DENIED",
		);
	});
});

describe("downloadData", () => {
	it("returns text content by default", async () => {
		asMock(sendMock).mockResolvedValue({
			Body: { transformToString: jest.fn().mockResolvedValue("hello") },
		});

		await expect(downloadData({ path: "file.txt" })).resolves.toBe("hello");
	});

	it("returns binary content as a Buffer", async () => {
		asMock(sendMock).mockResolvedValue({
			Body: {
				transformToByteArray: jest
					.fn()
					.mockResolvedValue(new Uint8Array([1, 2, 3])),
			},
		});

		const result = await downloadData({ path: "file.bin", binary: true });

		expect(Buffer.isBuffer(result)).toBe(true);
		expect([...result]).toEqual([1, 2, 3]);
	});
});

describe("metadataInfo", () => {
	testMissingMetadataFallbacks(metadataInfo, () => sendMock);
	it("returns file metadata from HeadObject", async () => {
		asMock(sendMock).mockResolvedValue({
			ContentType: "text/plain",
			ContentLength: 12,
			LastModified: new Date("2024-06-01"),
		});

		const result = await metadataInfo({ path: "file.txt" });

		expect(result).toMatchObject({
			type: "text/plain",
			name: "file.txt",
			size: 12,
		});
	});

	it("falls back to a directory listing when the head request fails", async () => {
		asMock(sendMock)
			.mockRejectedValueOnce(new Error("not found"))
			.mockResolvedValueOnce({ CommonPrefixes: [{ Prefix: "folder/" }] });

		const result = await metadataInfo({ path: "folder" });

		expect(result).toEqual({ type: "application/x-directory", name: "folder" });
	});
});

describe("list", () => {
	testCommonStorageListResults(list, () => sendMock);
	testRepeatedContinuationToken(list, () => sendMock, "reject");
});

describe("handleRequest", () => {
	testHandleRequestReadOperations(handleRequest, () => sendMock);

	it("rejects non-GET requests as read-only", async () => {
		await expect(
			handleRequest({ req: { method: "PUT" }, path: "file.txt" }),
		).rejects.toMatchObject({ message: "READ_ONLY_ACCESS", status: 403 });
	});

	it("downloads binary content when the binary flag is set", async () => {
		asMock(sendMock).mockResolvedValue({
			Body: {
				transformToByteArray: jest
					.fn()
					.mockResolvedValue(new Uint8Array([9, 8, 7])),
			},
		});

		const result = await handleRequest({
			req: { method: "GET", query: { binary: "true" } },
			path: "file.bin",
		});

		expect(Buffer.isBuffer(result)).toBe(true);
		expect([...result]).toEqual([9, 8, 7]);
	});

	it("treats a folder as a directory when only Contents are returned", async () => {
		asMock(sendMock)
			.mockRejectedValueOnce(new Error("not found"))
			.mockResolvedValueOnce({ Contents: [{ Key: "folder/item.txt" }] });

		const result = await metadataInfo({ path: "folder" });

		expect(result).toEqual({
			type: "application/x-directory",
			name: "folder",
		});
	});

	it("marks directory content types as folders in listings", async () => {
		asMock(sendMock).mockResolvedValue({
			Contents: [
				{
					Key: "root/subdir/file.txt",
					ContentType: "application/x-directory",
					Size: 0,
				},
			],
		});

		const items = await list({ path: "root" });
		expect(items[0]).toMatchObject({ name: "file.txt", stat: { type: "dir" } });
	});
});
