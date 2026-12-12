import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { roleAuth } from "@util/auth/roles";
import { deleteFile, downloadData, list, uploadData } from "@util/storage/aws";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const COMPLETION_PREFIX = "jobatarium/refresh-pending";
const JOB_ID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Completion = {
	jobId: string;
	organizationId: string;
	requesterId: string;
	group: string;
	sessionId: string;
};

function isCompletion(value: unknown): value is Completion {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const body = value as Record<string, unknown>;
	return (
		typeof body.jobId === "string" &&
		JOB_ID_PATTERN.test(body.jobId) &&
		typeof body.organizationId === "string" &&
		/^[0-9a-f-]{36}$/i.test(body.organizationId) &&
		typeof body.requesterId === "string" &&
		body.requesterId.length > 0 &&
		body.requesterId.length <= 256 &&
		typeof body.group === "string" &&
		/^[^./\\][^/\\]{0,179}$/.test(body.group) &&
		!body.group.includes("..") &&
		typeof body.sessionId === "string" &&
		/^\d{4}-\d{2}-\d{2} [^/\\\u0000-\u001f\u007f]{1,180}$/.test(body.sessionId)
	);
}

function userQueuePrefix(requesterId: string) {
	const userKey = createHash("sha256").update(requesterId).digest("hex");
	return `${COMPLETION_PREFIX}/${userKey}`;
}

function hasValidSignature(rawBody: string, provided: string, secret: string) {
	const expected = Buffer.from(
		`sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`,
	);
	const actual = Buffer.from(provided);
	return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Receives signed completion events from Jobatarium and persists them for the user. */
export async function POST(request: Request) {
	const secret = process.env.JOBATARIUM_CALLBACK_SECRET?.trim();
	if (!secret) {
		return NextResponse.json(
			{ error: "Callback is not configured." },
			{ status: 503 },
		);
	}
	const rawBody = await request.text();
	if (Buffer.byteLength(rawBody, "utf8") > 8_192) {
		return NextResponse.json(
			{ error: "Request body is too large." },
			{ status: 413 },
		);
	}
	if (
		!hasValidSignature(
			rawBody,
			request.headers.get("x-jobatarium-signature") || "",
			secret,
		)
	) {
		return NextResponse.json(
			{ error: "Invalid callback signature." },
			{ status: 401 },
		);
	}
	let body: unknown;
	try {
		body = JSON.parse(rawBody);
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}
	if (!isCompletion(body)) {
		return NextResponse.json({ error: "Invalid completion." }, { status: 400 });
	}
	const configuredOrganizationId =
		process.env.JOBATARIUM_ORGANIZATION_ID?.trim();
	if (!configuredOrganizationId) {
		return NextResponse.json(
			{ error: "Callback organization is not configured." },
			{ status: 503 },
		);
	}
	if (configuredOrganizationId !== body.organizationId) {
		return NextResponse.json(
			{ error: "Invalid callback organization." },
			{ status: 403 },
		);
	}
	try {
		const path = `${userQueuePrefix(body.requesterId)}/${body.jobId}.json`;
		await uploadData({
			path,
			data: JSON.stringify({
				jobId: body.jobId,
				group: body.group,
				sessionId: body.sessionId,
				completedAt: new Date().toISOString(),
			}),
		});
		return NextResponse.json(
			{ accepted: true },
			{ status: 202, headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		return NextResponse.json(
			{ error: "Could not persist completion." },
			{ status: 503 },
		);
	}
}

/** Lists durable completions waiting for this signed-in user's local session index. */
export async function GET(request: Request) {
	let user: any;
	try {
		user = await getSessionUser(request);
		if (!roleAuth(user.role, "student")) throw "ACCESS_DENIED";
	} catch (error) {
		return NextResponse.json(
			{ error: "Sign in to check completed sessions." },
			{ status: getAuthErrorStatus(error) },
		);
	}
	try {
		const prefix = userQueuePrefix(String(user.id));
		const files = await list({ path: prefix });
		const completions: Array<{
			jobId: string;
			group: string;
			sessionId: string;
		}> = [];
		for (const file of files
			.filter((item: any) => item.stat?.type === "file")
			.slice(0, 100)) {
			if (
				typeof file.name !== "string" ||
				!/^([0-9a-f-]{36})\.json$/i.test(file.name)
			)
				continue;
			try {
				const value = JSON.parse(
					await downloadData({ path: `${prefix}/${file.name}` }),
				);
				if (
					value &&
					typeof value.jobId === "string" &&
					JOB_ID_PATTERN.test(value.jobId) &&
					typeof value.group === "string" &&
					typeof value.sessionId === "string"
				) {
					completions.push({
						jobId: value.jobId,
						group: value.group,
						sessionId: value.sessionId,
					});
				}
			} catch {
				// Skip malformed records without hiding other pending completions.
			}
		}
		return NextResponse.json(
			{ completions },
			{ headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		return NextResponse.json(
			{ error: "Could not load completed sessions." },
			{ status: 503 },
		);
	}
}

/** Acknowledges a refresh only after the targeted local metadata update succeeds. */
export async function DELETE(request: Request) {
	try {
		assertSameOrigin(request);
	} catch {
		return NextResponse.json(
			{ error: "Invalid request origin." },
			{ status: 403 },
		);
	}
	let user: any;
	try {
		user = await getSessionUser(request);
		if (!roleAuth(user.role, "student")) throw "ACCESS_DENIED";
	} catch (error) {
		return NextResponse.json(
			{ error: "Sign in to acknowledge this session." },
			{ status: getAuthErrorStatus(error) },
		);
	}
	try {
		const jobId = new URL(request.url).searchParams.get("jobId") || "";
		if (!JOB_ID_PATTERN.test(jobId)) {
			return NextResponse.json({ error: "Invalid job id." }, { status: 400 });
		}
		await deleteFile({
			path: `${userQueuePrefix(String(user.id))}/${jobId}.json`,
		});
		return NextResponse.json(
			{ acknowledged: true },
			{ headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		return NextResponse.json(
			{ error: "Could not acknowledge completed session." },
			{ status: 503 },
		);
	}
}
