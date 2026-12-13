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
