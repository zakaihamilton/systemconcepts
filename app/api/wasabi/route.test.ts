import { roleAuth } from "@util/auth/roles";
import { getSessionUser } from "@util/auth/session";
import { getDownloadUrl, handleRequest } from "@util/storage/wasabi";
import { GET } from "./route";

jest.mock("@util/auth/session", () => {
	const { createSessionAuthMock } = require("@util/api/testApiMocks");
	return createSessionAuthMock("wasabi");
});
jest.mock("@util/auth/roles", () => {
	const { createRoleAuthMock } = require("@util/api/testApiMocks");
	return createRoleAuthMock("wasabi");
});
jest.mock("@util/api/safeError", () => {
	const { createSafeErrorMock } = require("@util/api/testApiMocks");
	return createSafeErrorMock("wasabi");
});
jest.mock("@util/storage/wasabi", () => ({
	getDownloadUrl: jest.fn(),
	handleRequest: jest.fn(),
}));
jest.mock("next/server", () => {
	const { createTestNextServer } = require("@util/api/testNextServer");
	return createTestNextServer({ redirect: true });
});

function request(
	query = "",
	cookie = "id=user; hash=secret",
	host = "systemconcepts-git-preview.vercel.app",
) {
	const headers = new Map([
		["cookie", cookie],
		["host", host],
	]);
	return {
		method: "GET",
		url: `https://${host}/api/wasabi${query}`,
		headers: {
			get: (name: any) => headers.get(name.toLowerCase()) || null,
			entries: () => headers.entries(),
		},
	};
}

describe("/api/wasabi", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		asMock(getSessionUser).mockResolvedValue({ id: "user", role: "student" });
		asMock(roleAuth).mockReturnValue(true);
		asMock(handleRequest).mockResolvedValue(Buffer.from("file-data"));
		asMock(getDownloadUrl).mockResolvedValue(
			"https://s3.wasabisys.com/bucket/sessions/test/file.txt?signature=test",
		);
	});

	it.each([
		["text", "?path=sessions%2Ftest%2Ffile.txt&type=file"],
		["binary", "?path=sessions%2Ftest%2Ffile.mp4&binary=true"],
	])("redirects authenticated %s file reads in production", async (_, query) => {
		const response = await GET(
			request(query, "id=user; hash=secret", "systemconcepts.app"),
		);

		expect(response.status).toBe(307);
		expect(response.headers.get("Location")).toContain("s3.wasabisys.com");
		expect(response.headers.get("Cache-Control")).toContain("no-store");
		expect(getDownloadUrl).toHaveBeenCalledWith({
			path: expect.stringMatching(/^sessions\/test\/file\./),
		});
		expect(handleRequest).not.toHaveBeenCalled();
	});

	it.each([
		["text", "?path=sessions%2Ftest%2Ffile.txt&type=file"],
		["binary", "?path=sessions%2Ftest%2Ffile.mp4&binary=true"],
	])("proxies authenticated %s file reads outside production", async (_, query) => {
		const response = await GET(request(query));

		expect(response.status).toBe(200);
		expect(handleRequest).toHaveBeenCalledWith({
			req: expect.objectContaining({ method: "GET" }),
			path: expect.stringMatching(/^sessions\/test\/file\./),
		});
		expect(getDownloadUrl).not.toHaveBeenCalled();
	});

	it("keeps directory listings in the API route in production", async () => {
		asMock(handleRequest).mockResolvedValue([
			{ name: "file.txt", type: "file" },
		]);

		const response = await GET(
			request(
				"?path=sessions%2Ftest&type=dir",
				"id=user; hash=secret",
				"systemconcepts.app",
			),
		);

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual([
			{ name: "file.txt", type: "file" },
		]);
		expect(handleRequest).toHaveBeenCalled();
		expect(getDownloadUrl).not.toHaveBeenCalled();
	});

	it("keeps existence checks in the API route", async () => {
		asMock(handleRequest).mockResolvedValue({ name: "file.txt", type: "file" });

		const response = await GET(
			request("?path=sessions%2Ftest%2Ffile.txt&exists=true"),
		);

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual({
			name: "file.txt",
			type: "file",
		});
		expect(handleRequest).toHaveBeenCalled();
		expect(getDownloadUrl).not.toHaveBeenCalled();
	});

	it("does not serve a file when credentials are missing", async () => {
		asMock(getSessionUser).mockRejectedValue("AUTHENTICATION_REQUIRED");

		const response = await GET(request("?path=sessions%2Ftest%2Ffile.txt", ""));

		expect(response.status).toBe(401);
		expect(response.headers.get("Cache-Control")).toContain("no-store");
		expect(handleRequest).not.toHaveBeenCalled();
		expect(getDownloadUrl).not.toHaveBeenCalled();
	});

	it("does not serve a file for unauthorized users", async () => {
		asMock(roleAuth).mockReturnValue(false);

		const response = await GET(request("?path=sessions%2Ftest%2Ffile.txt"));

		expect(response.status).toBe(403);
		expect(handleRequest).not.toHaveBeenCalled();
		expect(getDownloadUrl).not.toHaveBeenCalled();
	});

	it("returns plain text responses for non-object results", async () => {
		asMock(handleRequest).mockResolvedValue("plain-text");

		const response = await GET(request("?path=sessions%2Ftest%2Ffile.txt"));

		expect(response.status).toBe(200);
		expect(response.body).toBe("plain-text");
	});
});
