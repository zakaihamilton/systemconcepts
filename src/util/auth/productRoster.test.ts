import {
	PerministerApiError,
	perministerAuthEnabled,
	perministerProductRoster,
} from "@util/auth/perminister";
import { getSessionUser } from "@util/auth/session";
import { listCollection } from "@util/storage/mongo";
import {
	listRetainedLocalUsers,
	localUserMatchesMember,
	requireProductRosterManager,
	resolveProductRoleId,
} from "./productRoster";

jest.mock("@util/auth/perminister", () => ({
	...jest.requireActual("@util/auth/perminister"),
	perministerAuthEnabled: jest.fn(),
	perministerProductRoster: jest.fn(),
}));
jest.mock("@util/auth/session", () => ({
	AUTHENTICATION_REQUIRED: "AUTHENTICATION_REQUIRED",
	getAuthErrorStatus: jest.fn(),
	getSessionUser: jest.fn(),
}));
jest.mock("@util/storage/mongo", () => ({ listCollection: jest.fn() }));
jest.mock("next/server", () => ({
	NextResponse: {
		json: (body: unknown, init: ResponseInit = {}) => ({
			status: init.status ?? 200,
			headers: init.headers ?? {},
			json: async () => body,
		}),
	},
}));

const sessionToken = `11111111-1111-4111-8111-111111111111.${"A".repeat(43)}`;

function request(token = sessionToken) {
	return {
		cookies: {
			get: (name: string) =>
				name === "session" ? { value: token } : undefined,
		},
	};
}

describe("Perminister product roster authorization", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		asMock(perministerAuthEnabled).mockReturnValue(true);
		asMock(getSessionUser).mockResolvedValue({ id: "local", role: "admin" });
	});

	it("requires Perminister mode and a valid signed-in Perminister session", async () => {
		asMock(perministerAuthEnabled).mockReturnValue(false);
		await expect(requireProductRosterManager(request())).rejects.toMatchObject({
			status: 403,
		});
		expect(getSessionUser).not.toHaveBeenCalled();

		asMock(perministerAuthEnabled).mockReturnValue(true);
		await expect(
			requireProductRosterManager(request("legacy-session")),
		).rejects.toBe("AUTHENTICATION_REQUIRED");
		expect(getSessionUser).not.toHaveBeenCalled();
	});

	it("relies on Perminister's current product Owner/Admin check", async () => {
		asMock(perministerProductRoster).mockRejectedValue(
			new PerministerApiError("ACCESS_DENIED", 403),
		);
		const currentRequest = request();

		await expect(
			requireProductRosterManager(currentRequest),
		).rejects.toMatchObject({
			status: 403,
		});
		expect(getSessionUser).toHaveBeenCalledWith(currentRequest);
		expect(perministerProductRoster).toHaveBeenCalledWith(sessionToken);
	});

	it("returns the live provider roster only after the manager endpoint succeeds", async () => {
		const roster = { members: [], invitations: [], roles: [] };
		asMock(perministerProductRoster).mockResolvedValue(roster);

		await expect(requireProductRosterManager(request())).resolves.toEqual({
			token: sessionToken,
			roster,
		});
	});

	it("matches retained profiles only through supported subject, legacy, or verified email links", () => {
		const user = { id: "legacy-user", email: "person@example.com" };
		expect(
			localUserMatchesMember(user, {
				subjectId: "subject-id",
				legacyAccountId: "legacy-user",
				email: "other@example.com",
				emailVerified: false,
			}),
		).toBe(true);
		expect(
			localUserMatchesMember(user, {
				subjectId: "subject-id",
				email: "person@example.com",
				emailVerified: false,
			}),
		).toBe(false);
		expect(
			localUserMatchesMember(user, {
				subjectId: "subject-id",
				email: "person@example.com",
				emailVerified: true,
			}),
		).toBe(true);
	});

	it("matches verified Gmail dot aliases but keeps non-Gmail dots significant", () => {
		expect(
			localUserMatchesMember(
				{ id: "janesmith", email: "jane.smith@gmail.com" },
				{
					subjectId: "subject-id",
					email: "janesmith@googlemail.com",
					emailVerified: true,
				},
			),
		).toBe(true);
		expect(
			localUserMatchesMember(
				{ id: "janesmith", email: "jane.smith@gmail.com" },
				{
					subjectId: "subject-id",
					email: "janesmith@googlemail.com",
					emailVerified: false,
				},
			),
		).toBe(false);
		expect(
			localUserMatchesMember(
				{ id: "firstlast", email: "first.last@example.com" },
				{
					subjectId: "subject-id",
					email: "firstlast@example.com",
					emailVerified: true,
				},
			),
		).toBe(false);
	});

	it("returns only product catalog roles for local roster mutations", () => {
		const roster = {
			members: [],
			invitations: [],
			roles: [
				{ id: "role-teacher", name: "Teacher", role: "teacher" },
				{ id: "role-custom", name: "Custom", role: "custom" },
			],
		};
		expect(resolveProductRoleId(roster, "teacher")).toBe("role-teacher");
		expect(() => resolveProductRoleId(roster, "custom")).toThrow(
			"INVALID_ROLE",
		);
	});
});

describe("retained local profiles", () => {
	it("excludes currently linked Perminister members and sanitizes retained records", async () => {
		asMock(listCollection).mockResolvedValue([
			{
				id: "active-user",
				perministerSubjectId: "active-subject",
				firstName: "Active",
				lastName: "Member",
				email: "active@example.com",
			},
			{
				id: "retained-user",
				perministerSubjectId: null,
				firstName: "Retained",
				lastName: "Person",
				email: "retained@example.com",
				secret: "must not escape",
			},
		]);

		await expect(
			listRetainedLocalUsers({
				members: [
					{
						subjectId: "active-subject",
						email: null,
						firstName: null,
						lastName: null,
						emailVerified: false,
						status: "active",
						membershipRole: "member",
						roleId: null,
						role: null,
						roleName: null,
						legacyAccountId: null,
						username: null,
					},
				],
				invitations: [],
				roles: [],
			}),
		).resolves.toEqual([
			{
				id: "retained-user",
				firstName: "Retained",
				lastName: "Person",
				email: "retained@example.com",
				utc: null,
			},
		]);
	});
});
