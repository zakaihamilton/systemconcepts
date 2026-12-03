import {
	findRecord,
	insertRecord,
	listCollection,
	replaceRecord,
} from "@util/storage/mongo";
import {
	localUserForPerministerSession,
	type PerministerSession,
	PerministerUnavailableError,
	perministerProductAccessForSubject,
} from "./perminister";

jest.mock("@util/storage/mongo", () => ({
	findRecord: jest.fn(),
	insertRecord: jest.fn(),
	listCollection: jest.fn(),
	replaceRecord: jest.fn(),
}));

const organizationId = "11111111-1111-4111-8111-111111111111";
const subjectId = "22222222-2222-4222-8222-222222222222";

function session(
	role: string | null = "teacher",
	options: { username?: string | null; legacyAccountId?: string | null } = {},
): PerministerSession {
	return {
		account: {
			subjectId,
			email: "person@example.com",
			username: options.username ?? null,
			legacyAccountId: options.legacyAccountId ?? null,
			firstName: "Person",
			lastName: "Example",
		},
		session: {},
		organizations: [
			{
				organizationId,
				organizationName: "System Concepts",
				productId: "systemconcepts",
				platformAdmin: false,
				resourceRoles:
					role === null
						? []
						: [
								{
									scope: {
										kind: "product",
										organizationId,
										productId: "systemconcepts",
									},
									role,
									actions: [`systemconcepts:access:${role}`],
								},
							],
			},
		],
	};
}

describe("Perminister-backed local profile provisioning", () => {
	const originalOrganizationId = process.env.PERMINISTER_ORGANIZATION_ID;

	beforeEach(() => {
		jest.clearAllMocks();
		process.env.PERMINISTER_ORGANIZATION_ID = organizationId;
		asMock(listCollection).mockResolvedValue([]);
		asMock(findRecord).mockResolvedValue(null);
		asMock(insertRecord).mockResolvedValue(undefined);
		asMock(replaceRecord).mockResolvedValue(undefined);
	});

	afterAll(() => {
		if (originalOrganizationId === undefined) {
			delete process.env.PERMINISTER_ORGANIZATION_ID;
		} else {
			process.env.PERMINISTER_ORGANIZATION_ID = originalOrganizationId;
		}
	});

	it("does not create a local profile without an active product membership", async () => {
		const missingMembership = session("teacher");
		missingMembership.organizations = [];

		await expect(
			localUserForPerministerSession(missingMembership),
		).rejects.toThrow("does not have access");
		expect(findRecord).not.toHaveBeenCalled();
		expect(insertRecord).not.toHaveBeenCalled();
	});

	it("rejects missing or unsupported catalog roles before provisioning", async () => {
		await expect(localUserForPerministerSession(session(null))).rejects.toThrow(
			"role has not been assigned",
		);
		await expect(
			localUserForPerministerSession(session("superadmin")),
		).rejects.toThrow("role has not been assigned");
		expect(findRecord).not.toHaveBeenCalled();
		expect(insertRecord).not.toHaveBeenCalled();
	});

	it("provisions an eligible account using the immutable subject ID", async () => {
		const result = await localUserForPerministerSession(session("student"));

		expect(insertRecord).toHaveBeenCalledWith({
			collectionName: "users",
			record: expect.objectContaining({
				id: subjectId,
				perministerSubjectId: subjectId,
				role: "student",
				email: "person@example.com",
			}),
		});
		expect(result).toMatchObject({ id: subjectId, role: "student" });
	});

	it("preserves a matching legacy local ID while linking it to the Perminister subject", async () => {
		const existing = { id: "legacy-person", firstName: "Old", role: "visitor" };
		asMock(findRecord).mockImplementation(async ({ query }: any) =>
			query.id === "legacy-person" ? existing : null,
		);

		const result = await localUserForPerministerSession(
			session("teacher", {
				username: "legacy-person",
				legacyAccountId: "legacy-person",
			}),
		);

		expect(result).toMatchObject({ id: "legacy-person", role: "teacher" });
		expect(replaceRecord).toHaveBeenCalledWith({
			collectionName: "users",
			query: { id: "legacy-person" },
			record: { ...existing, perministerSubjectId: subjectId },
		});
		expect(insertRecord).not.toHaveBeenCalled();
	});

	it("links a verified Gmail alias to a profile with another dot spelling", async () => {
		const existing = {
			id: "jane-profile",
			email: "jane.smith@gmail.com",
			role: "visitor",
		};
		asMock(listCollection).mockResolvedValue([
			{ id: existing.id, email: existing.email },
		]);
		asMock(findRecord).mockImplementation(async ({ query }: any) =>
			query.id === existing.id ? existing : null,
		);

		const result = await localUserForPerministerSession(session(), {
			verifiedEmail: "j.a.n.e.s.m.i.t.h@googlemail.com",
		});

		expect(result).toMatchObject({ id: existing.id, role: "teacher" });
		expect(replaceRecord).toHaveBeenCalledWith({
			collectionName: "users",
			query: { id: existing.id },
			record: { ...existing, perministerSubjectId: subjectId },
		});
		const [{ query }] = asMock(listCollection).mock.calls[0] as any;
		expect(query.email).toBeInstanceOf(RegExp);
		expect(query.email.test("jane.smith@gmail.com")).toBe(true);
		expect(query.email.test("janesmith@googlemail.com")).toBe(true);
	});

	it("rejects verified Gmail identities that match multiple local profiles", async () => {
		asMock(listCollection).mockResolvedValue([
			{ id: "profile-one", email: "jane.smith@gmail.com" },
			{ id: "profile-two", email: "janesmith@googlemail.com" },
		]);

		await expect(
			localUserForPerministerSession(session(), {
				verifiedEmail: "jane.smith@gmail.com",
			}),
		).rejects.toThrow("conflicts with multiple System Concepts accounts");
		expect(replaceRecord).not.toHaveBeenCalled();
		expect(insertRecord).not.toHaveBeenCalled();
	});

	it("rejects ambiguous legacy identifiers instead of linking either profile", async () => {
		asMock(findRecord).mockImplementation(async ({ query }: any) => {
			if (query.id === "legacy-person") return { id: "legacy-person" };
			if (query.id === "username-person") return { id: "username-person" };
			return null;
		});

		await expect(
			localUserForPerministerSession(
				session("teacher", {
					username: "username-person",
					legacyAccountId: "legacy-person",
				}),
			),
		).rejects.toThrow("conflicts with an existing System Concepts ID");
		expect(replaceRecord).not.toHaveBeenCalled();
		expect(insertRecord).not.toHaveBeenCalled();
	});
});

describe("Perminister product access lookup", () => {
	const originalEnv = {
		baseUrl: process.env.PERMINISTER_BASE_URL,
		clientId: process.env.PERMINISTER_APP_CLIENT_ID,
		clientSecret: process.env.PERMINISTER_APP_CLIENT_SECRET,
		organizationId: process.env.PERMINISTER_ORGANIZATION_ID,
	};
	const originalFetch = global.fetch;

	beforeEach(() => {
		process.env.PERMINISTER_BASE_URL = "https://perminister.example";
		process.env.PERMINISTER_APP_CLIENT_ID =
			"11111111-1111-4111-8111-111111111111";
		process.env.PERMINISTER_APP_CLIENT_SECRET = "a-valid-test-secret-value";
		process.env.PERMINISTER_ORGANIZATION_ID = organizationId;
	});

	afterEach(() => {
		global.fetch = originalFetch;
		for (const [key, value] of Object.entries({
			PERMINISTER_BASE_URL: originalEnv.baseUrl,
			PERMINISTER_APP_CLIENT_ID: originalEnv.clientId,
			PERMINISTER_APP_CLIENT_SECRET: originalEnv.clientSecret,
			PERMINISTER_ORGANIZATION_ID: originalEnv.organizationId,
		})) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	});

	it("returns the live product role from Perminister", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({ active: true, role: "admin" }),
		}) as typeof fetch;

		await expect(
			perministerProductAccessForSubject(subjectId),
		).resolves.toEqual({
			active: true,
			role: "admin",
		});
		const [requestUrl, options] = asMock(global.fetch).mock.calls[0];
		expect(String(requestUrl)).toContain("/api/auth/consumer/product-access?");
		expect(options).toMatchObject({
			cache: "no-store",
			headers: expect.objectContaining({
				"X-Perminister-Client-Id": "11111111-1111-4111-8111-111111111111",
			}),
		});
	});

	it("returns an unassigned role for a missing or unsupported grant", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({ active: true, role: "custom-role" }),
		}) as typeof fetch;

		await expect(
			perministerProductAccessForSubject(subjectId),
		).resolves.toEqual({
			active: true,
			role: null,
		});
	});

	it("fails closed when the provider is unavailable", async () => {
		global.fetch = jest
			.fn()
			.mockRejectedValue(new Error("network unavailable")) as typeof fetch;

		await expect(
			perministerProductAccessForSubject(subjectId),
		).rejects.toBeInstanceOf(PerministerUnavailableError);
	});
});
