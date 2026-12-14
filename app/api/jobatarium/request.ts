import "server-only";

import { assertSameOrigin } from "@util/auth/requestSecurity";
import { roleAuth } from "@util/auth/roles";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { NextResponse } from "next/server";

type RequestFailure = { error: NextResponse };

export async function authorizeJobatariumRequest(
	request: Request,
	adminOnly = false,
): Promise<{ requesterId: string } | RequestFailure> {
	try {
		assertSameOrigin(request);
	} catch {
		return {
			error: NextResponse.json(
				{ error: "Invalid request origin." },
				{ status: 403 },
			),
		};
	}

	try {
		const user = await getSessionUser(request);
		if (adminOnly && !roleAuth(user.role, "admin")) throw "ACCESS_DENIED";
		const requesterId = String(user.id || "");
		if (!requesterId) throw new Error("Missing user id.");
		return { requesterId };
	} catch (error) {
		return {
			error: NextResponse.json(
				{ error: "Sign in to submit sessions." },
				{ status: getAuthErrorStatus(error) },
			),
		};
	}
}

export async function readJobatariumSessions(
	request: Request,
	maxSessions: number,
): Promise<{ sessions: unknown[]; retryToken?: string } | RequestFailure> {
	let body: any;
	try {
		body = await request.json();
	} catch {
		return {
			error: NextResponse.json(
				{ error: "Invalid JSON body." },
				{ status: 400 },
			),
		};
	}
	if (
		!body ||
		typeof body !== "object" ||
		Array.isArray(body) ||
		!Array.isArray(body.sessions) ||
		body.sessions.length === 0 ||
		body.sessions.length > maxSessions
	) {
		return {
			error: NextResponse.json(
				{ error: `Provide 1 to ${maxSessions} sessions.` },
				{ status: 400 },
			),
		};
	}
	const retryToken = body.retryToken;
	if (
		retryToken !== undefined &&
		(typeof retryToken !== "string" ||
			!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
				retryToken,
			))
	) {
		return {
			error: NextResponse.json(
				{ error: "Invalid retry token." },
				{ status: 400 },
			),
		};
	}
	return { sessions: body.sessions, ...(retryToken && { retryToken }) };
}

export function getJobatariumProducerConfig() {
	const organizationId = process.env.JOBATARIUM_ORGANIZATION_ID?.trim();
	const producerToken = process.env.JOBATARIUM_PRODUCER_TOKEN?.trim();
	if (
		!organizationId ||
		!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
			organizationId,
		) ||
		!producerToken
	) {
		return null;
	}
	return { organizationId, producerToken };
}

export function jobatariumConfigurationError() {
	return NextResponse.json(
		{ error: "Jobatarium submission is not configured." },
		{ status: 503 },
	);
}
