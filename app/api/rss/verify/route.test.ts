import { authenticateTokenRequest } from "@util/api/api";
import { perministerAuthEnabled } from "@util/auth/perminister";
import { unstable_cache } from "next/cache";
import { POST } from "./route";

jest.mock("@util/api/api", () => ({
	authenticateTokenRequest: jest.fn(),
}));

jest.mock("@util/auth/perminister", () => ({
	perministerAuthEnabled: jest.fn(() => false),
}));

jest.mock("next/cache", () => ({
	unstable_cache: jest.fn((callback) => callback),
}));


jest.mock("next/server", () => {
	const NextResponse: any = function (
		body: any,
		init: ResponseInit = {},
	) {
		const headers = new Map(
			Object.entries(init.headers ?? {}).map(([name, value]) => [
				name.toLowerCase(),
				String(value),
			]),
		);
		return {
			body,
			status: init.status ?? 200,
			headers: {
				get: (name: string) => headers.get(name.toLowerCase()) ?? null,
			},
			json: async () =>
				typeof body === "string" ? JSON.parse(body) : body,
		};
	};
	NextResponse.json = (body: any, init: ResponseInit = {}) =>
		NextResponse(body, init);
	return { NextResponse };
});

function makeRequest({ internalKey, body }: any) {
	return {
		headers: {
			get: (name: any) =>
				name === "x-internal-key" ? (internalKey ?? null) : null,
		},
		json: async () => body,
	};
}

function verifyTokenRequest() {
	return makeRequest({
		internalKey: "internal-secret",
		body: { id: "user-1", token: "raw-token" },
	});
}

describe("POST /api/rss/verify", () => {
	const originalSecret = process.env.AWS_SECRET;

	beforeEach(() => {
		jest.clearAllMocks();
		asMock(perministerAuthEnabled).mockReturnValue(false);
		process.env.AWS_SECRET = "internal-secret";
	});

	afterAll(() => {
		process.env.AWS_SECRET = originalSecret;
	});

	it("caches token verification by id and a token digest", async () => {
		asMock(authenticateTokenRequest).mockResolvedValue({ id: "user-1" });
		const response = await POST(verifyTokenRequest());

		expect(await response.json()).toEqual({ ok: true });
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		expect(unstable_cache).toHaveBeenCalledWith(
			expect.any(Function),
			["rss-auth", "user-1", expect.stringMatching(/^[a-f0-9]{64}$/)],
			{ revalidate: 60 },
		);
		expect(asMock(unstable_cache).mock.calls[0][1]).not.toContain("raw-token");
		expect(authenticateTokenRequest).toHaveBeenCalledWith(
			new URLSearchParams({ id: "user-1", token: "raw-token" }),
		);
	});

	it("checks Perminister-backed token access without using the cache", async () => {
		asMock(perministerAuthEnabled).mockReturnValue(true);
		asMock(authenticateTokenRequest).mockResolvedValue({ id: "user-1" });
		const response = await POST(verifyTokenRequest());

		expect(await response.json()).toEqual({ ok: true });
		expect(unstable_cache).not.toHaveBeenCalled();
		expect(authenticateTokenRequest).toHaveBeenCalledWith(
			new URLSearchParams({ id: "user-1", token: "raw-token" }),
		);
	});

	it("rejects calls without the internal key before using the cache", async () => {
		const response = await POST(
			makeRequest({ body: { id: "user-1", token: "raw-token" } }),
		);

		expect(response.status).toBe(403);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		expect(unstable_cache).not.toHaveBeenCalled();
	});

	it("returns ok false when id or token is missing", async () => {
		const response = await POST(
			makeRequest({
				internalKey: "internal-secret",
				body: { id: "user-1" },
			}),
		);

		expect(await response.json()).toEqual({ ok: false });
		expect(authenticateTokenRequest).not.toHaveBeenCalled();
	});

	it("returns ok false when token verification fails", async () => {
		asMock(authenticateTokenRequest).mockResolvedValue(false);

		const response = await POST(
			makeRequest({
				internalKey: "internal-secret",
				body: { id: "user-1", token: "bad-token" },
			}),
		);

		expect(await response.json()).toEqual({ ok: false });
	});

	it("returns ok false for unexpected verification errors", async () => {
		asMock(authenticateTokenRequest).mockRejectedValue(new Error("db down"));

		const response = await POST(verifyTokenRequest());

		expect(await response.json()).toEqual({ ok: false });
	});
});
