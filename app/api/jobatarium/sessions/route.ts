import "server-only";

import { createHash } from "node:crypto";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JOBATARIUM_JOBS_URL = "https://jobatarium.vercel.app/api/jobs";
const JOBATARIUM_HANDLER = "screens.transcriber.process";
const MAX_SOURCE_KEYS = 500;
const MAX_SOURCE_KEY_LENGTH = 512;
const SUBMIT_CONCURRENCY = 5;

function normalizeSourceKey(value: unknown) {
	if (
		typeof value !== "string" ||
		value.length === 0 ||
		value.length > MAX_SOURCE_KEY_LENGTH ||
		value.startsWith("/") ||
		value.includes("\\")
	) {
		return null;
	}

	const segments = value.split("/");
	if (
		segments.length < 3 ||
		segments.length > 10 ||
		segments.some(
			(segment) =>
				!segment ||
				segment === "." ||
				segment === ".." ||
				segment.length > 180 ||
				/[\u0000-\u001f\u007f]/.test(segment),
		) ||
		!/^\d{4}$/.test(segments[segments.length - 2] ?? "") ||
		!/\.m4a$/i.test(segments[segments.length - 1] ?? "")
	) {
		return null;
	}

	return segments.join("/");
}

export async function POST(request: any) {
	try {
		assertSameOrigin(request);
	} catch {
		return NextResponse.json(
			{ error: "Invalid request origin." },
			{ status: 403 },
		);
	}

	try {
		await getSessionUser(request);
	} catch (error) {
		return NextResponse.json(
			{ error: "Sign in to submit sessions." },
			{ status: getAuthErrorStatus(error) },
		);
	}

	let body: any;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	if (
		!body ||
		typeof body !== "object" ||
		Array.isArray(body) ||
		!Array.isArray(body.sourceKeys) ||
		body.sourceKeys.length === 0 ||
		body.sourceKeys.length > MAX_SOURCE_KEYS
	) {
		return NextResponse.json(
			{ error: "Provide 1 to " + MAX_SOURCE_KEYS + " source keys." },
			{ status: 400 },
		);
	}

	const organizationId = process.env.JOBATARIUM_ORGANIZATION_ID?.trim();
	const producerToken = process.env.JOBATARIUM_PRODUCER_TOKEN?.trim();
	if (
		!organizationId ||
		!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
			organizationId,
		) ||
		!producerToken
	) {
		return NextResponse.json(
			{ error: "Jobatarium submission is not configured." },
			{ status: 503 },
		);
	}

	const submittedSourceKeys: unknown[] = body.sourceKeys;
	const normalizedSourceKeys = submittedSourceKeys
		.map((sourceKey) => normalizeSourceKey(sourceKey))
		.filter((sourceKey): sourceKey is string => typeof sourceKey === "string");
	const sourceKeys = [...new Set(normalizedSourceKeys)];
	let queued = 0;
	let failed = submittedSourceKeys.length - normalizedSourceKeys.length;
	let nextIndex = 0;

	async function submitNext() {
		while (nextIndex < sourceKeys.length) {
			const sourceKey = sourceKeys[nextIndex++];
			const idempotencyKey =
				"systemconcepts:" +
				createHash("sha256").update(sourceKey).digest("hex");

			try {
				const response = await fetch(JOBATARIUM_JOBS_URL, {
					method: "POST",
					headers: {
						authorization: "Bearer " + producerToken,
						"content-type": "application/json",
						"idempotency-key": idempotencyKey,
					},
					body: JSON.stringify({
						organizationId,
						handler: JOBATARIUM_HANDLER,
						payload: { arguments: { sourceKey } },
					}),
					cache: "no-store",
					redirect: "error",
					signal: AbortSignal.timeout(15_000),
				});
				if (response.ok) queued += 1;
				else failed += 1;
			} catch {
				failed += 1;
			}
		}
	}

	await Promise.all(
		Array.from(
			{ length: Math.min(SUBMIT_CONCURRENCY, sourceKeys.length) },
			() => submitNext(),
		),
	);

	return NextResponse.json({ queued, failed });
}
