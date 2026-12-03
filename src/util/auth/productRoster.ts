import "server-only";

import { getSafeError } from "@util/api/safeError";
import {
	isPerministerSessionToken,
	PerministerApiError,
	type PerministerProductRoster,
	perministerAuthEnabled,
	perministerProductRoster,
} from "@util/auth/perminister";
import {
	AUTHENTICATION_REQUIRED,
	getAuthErrorStatus,
	getSessionUser,
} from "@util/auth/session";
import { listCollection } from "@util/storage/mongo";
import { NextResponse } from "next/server";
import { emailIdentityKey, gmailIdentityLocalPart } from "./emailIdentity";

export async function requireProductRosterManager(request: any) {
	if (!perministerAuthEnabled()) {
		throw new PerministerApiError("ACCESS_DENIED", 403);
	}
	const token = request.cookies?.get("session")?.value;
	if (!token || !isPerministerSessionToken(token)) {
		throw AUTHENTICATION_REQUIRED;
	}
	await getSessionUser(request);
	const roster = await perministerProductRoster(token);
	return { token, roster };
}

export async function listRetainedLocalUsers(roster: PerministerProductRoster) {
	const users: any[] = [];
	for (let skip = 0; ; skip += 500) {
		const page = await listCollection({
			collectionName: "users",
			fields: {
				_id: 0,
				id: 1,
				firstName: 1,
				lastName: 1,
				email: 1,
				utc: 1,
				perministerSubjectId: 1,
			},
			skip,
			limit: 500,
		});
		users.push(...page);
		if (page.length < 500) break;
	}
	return users
		.filter(
			(user: any) =>
				typeof user?.id === "string" &&
				!roster.members.some((member) => localUserMatchesMember(user, member)),
		)
		.map((user: any) => ({
			id: user.id,
			firstName: typeof user.firstName === "string" ? user.firstName : "",
			lastName: typeof user.lastName === "string" ? user.lastName : "",
			email: typeof user.email === "string" ? user.email : "",
			utc: user.utc ?? null,
		}));
}

export function localUserMatchesMember(user: any, member: any): boolean {
	const localId = typeof user?.id === "string" ? user.id.toLowerCase() : "";
	if (
		typeof member?.subjectId === "string" &&
		typeof user?.perministerSubjectId === "string" &&
		user.perministerSubjectId === member.subjectId
	) {
		return true;
	}
	for (const legacyId of [member?.legacyAccountId, member?.username]) {
		if (
			typeof legacyId === "string" &&
			legacyId.trim().toLowerCase() === localId
		) {
			return true;
		}
	}
	if (member?.emailVerified !== true) return false;
	const email =
		typeof member.email === "string" ? member.email.trim().toLowerCase() : "";
	const localEmail =
		typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
	if (email && emailIdentityKey(email) === emailIdentityKey(localEmail))
		return true;
	const gmailLocalPart = gmailIdentityLocalPart(email);
	return (
		gmailLocalPart !== null &&
		/^[a-z0-9_-]{1,254}$/.test(gmailLocalPart) &&
		gmailLocalPart === localId
	);
}

export function productRosterError(error: unknown) {
	let status = getAuthErrorStatus(error, 500);
	if (error instanceof PerministerApiError) status = error.status;
	return NextResponse.json(
		{ err: getSafeError(error) },
		{
			status,
			headers: { "Cache-Control": "no-store, max-age=0" },
		},
	);
}

export function resolveProductRoleId(
	roster: PerministerProductRoster,
	role: unknown,
) {
	if (
		typeof role !== "string" ||
		!["visitor", "student", "upper", "teacher", "admin"].includes(role)
	) {
		throw new PerministerApiError("INVALID_ROLE", 400);
	}
	const matches = roster.roles.filter((item) => item.role === role);
	if (matches.length !== 1) throw new PerministerApiError("INVALID_ROLE", 400);
	return matches[0].id;
}
