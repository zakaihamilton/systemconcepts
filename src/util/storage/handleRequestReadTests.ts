export function testHandleRequestReadOperations(
	handleRequest: (options: any) => Promise<any>,
	getSendMock: () => any,
) {
	it("validates the resolved path before dispatching", async () => {
		await expect(
			handleRequest({ req: { method: "GET", query: {} }, path: "../secret" }),
		).rejects.toThrow("ACCESS_DENIED");
	});

	it("returns exists metadata for GET requests", async () => {
		asMock(getSendMock()).mockResolvedValue({
			ContentType: "text/plain",
			ContentLength: 3,
			LastModified: new Date("2024-01-01"),
		});
		const result = await handleRequest({
			req: { method: "GET", query: { exists: "true" } },
			path: "file.txt",
		});
		expect(result).toMatchObject({ type: "file", name: "file.txt" });
	});

	it("returns an empty object for exists checks on missing files", async () => {
		asMock(getSendMock()).mockRejectedValue(new Error("not found"));
		const result = await handleRequest({
			req: { method: "GET", query: { exists: "true" } },
			path: "missing.txt",
		});
		expect(result).toEqual({});
	});

	it("lists a directory for type=dir GET requests", async () => {
		asMock(getSendMock()).mockResolvedValue({
			CommonPrefixes: [{ Prefix: "sub/" }],
			Contents: [],
		});
		const result = await handleRequest({
			req: { method: "GET", query: { type: "dir" } },
			path: "root",
		});
		expect(result).toEqual([{ type: "dir", name: "sub" }]);
	});

	it("downloads file content for plain GET requests", async () => {
		asMock(getSendMock()).mockResolvedValue({
			Body: { transformToString: jest.fn().mockResolvedValue("contents") },
		});
		const result = await handleRequest({
			req: { method: "GET", query: {} },
			path: "file.txt",
		});
		expect(result).toBe("contents");
	});

	it("reads the path from request headers when not explicitly provided", async () => {
		asMock(getSendMock()).mockResolvedValue({
			Body: { transformToString: jest.fn().mockResolvedValue("via-header") },
		});
		const result = await handleRequest({
			req: {
				method: "GET",
				query: {},
				headers: { path: encodeURIComponent("header.txt") },
			},
		});
		expect(result).toBe("via-header");
	});
}

export function testCommonStorageListResults(
	list: (options: any) => Promise<any[]>,
	getSendMock: () => any,
) {
	it("collects files and folders across pages", async () => {
		asMock(getSendMock())
			.mockResolvedValueOnce({
				CommonPrefixes: [{ Prefix: "sub/" }],
				Contents: [
					{
						Key: "a.txt",
						ContentType: "text/plain",
						Size: 10,
						LastModified: new Date("2024-01-01"),
					},
				],
				NextContinuationToken: "token-1",
			})
			.mockResolvedValueOnce({ Contents: [{ Key: "b.txt", Size: 5 }] });
		const items = await list({ path: "root" });
		expect(items.map((item) => item.name)).toEqual(["sub", "a.txt", "b.txt"]);
	});

	it("skips content entries without a resolvable name", async () => {
		asMock(getSendMock()).mockResolvedValue({
			Contents: [{ Key: "root/", Size: 0 }],
		});
		const items = await list({ path: "root" });
		expect(items).toEqual([]);
	});
}

export function testRepeatedContinuationToken(
	list: (options: any) => Promise<any[]>,
	getSendMock: () => any,
	behavior: "stop" | "reject",
) {
	it(
		behavior === "stop"
			? "stops when a continuation token repeats"
			: "fails when a continuation token repeats",
		async () => {
			asMock(getSendMock()).mockResolvedValue({
				Contents: [{ Key: "a.txt", Size: 1 }],
				NextContinuationToken: "same-token",
			});

			if (behavior === "reject") {
				await expect(list({ path: "root" })).rejects.toThrow(
					"Wasabi listing repeated a continuation token",
				);
			} else {
				await list({ path: "root" });
			}
			expect(getSendMock()).toHaveBeenCalledTimes(2);
		},
	);
}

export function testMissingMetadataFallbacks(
	metadataInfo: (options: any) => Promise<any>,
	getSendMock: () => any,
) {
	it("returns null when neither the file nor a folder exists", async () => {
		asMock(getSendMock())
			.mockRejectedValueOnce(new Error("not found"))
			.mockResolvedValueOnce({ Contents: [], CommonPrefixes: [] });
		await expect(metadataInfo({ path: "missing" })).resolves.toBe(null);
	});

	it("returns null when the fallback listing also throws", async () => {
		asMock(getSendMock()).mockRejectedValue(new Error("still failing"));
		await expect(metadataInfo({ path: "missing" })).resolves.toBe(null);
	});
}

export function testDirectoryMetadataFallback(
	metadataInfo: (options: any) => Promise<any>,
	getSendMock: () => any,
) {
	it("falls back to a directory listing when the head request fails", async () => {
		asMock(getSendMock())
			.mockRejectedValueOnce(new Error("not found"))
			.mockResolvedValueOnce({ CommonPrefixes: [{ Prefix: "folder/" }] });

		await expect(metadataInfo({ path: "folder" })).resolves.toEqual({
			type: "application/x-directory",
			name: "folder",
		});
	});
}

export function testFileMetadataFromHead(
	metadataInfo: (options: any) => Promise<any>,
	getSendMock: () => any,
	size: number,
	lastModified: Date,
) {
	it("returns file metadata from HeadObject", async () => {
		asMock(getSendMock()).mockResolvedValue({
			ContentType: "text/plain",
			ContentLength: size,
			LastModified: lastModified,
		});

		await expect(metadataInfo({ path: "file.txt" })).resolves.toMatchObject({
			type: "text/plain",
			name: "file.txt",
			size,
		});
	});
}
