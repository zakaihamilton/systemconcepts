import {
	perministerAuthEnabled,
	perministerProductAccessForSubject,
} from "@util/auth/perminister";
import { checkRateLimit } from "@util/auth/rateLimit";
import { getTrustedClientIp } from "@util/auth/requestSecurity";
import { findRecord } from "@util/storage/mongo";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { JSON_HEADERS } from "./httpHeaders";

export function jsonError(
	message: any,
	status = 500,
	headers: Record<string, any> = {},
) {
	return NextResponse.json(
		{ err: message },
		{ status, headers: { ...JSON_HEADERS, ...headers } },
	);
}

export function jsonSuccess(
	data: any,
	status = 200,
	headers: Record<string, any> = {},
) {
	return NextResponse.json(data, {
		status,
		headers: { ...JSON_HEADERS, ...headers },
	});
}

export function getClientIp(request: any) {
	return getTrustedClientIp(request);
}

export async function enforceRateLimit(request: any, options: any) {
	try {
		await checkRateLimit({ ip: getClientIp(request) }, options);
		return null;
	} catch (err: any) {
		if (err === "RATE_LIMIT_EXCEEDED") {
			return jsonError("Too many requests. Please try again later.", 429);
		}
		throw err;
	}
}

export function timingSafeEqual(a: any, b: any) {
	if (typeof a !== "string" || typeof b !== "string") return false;
	const aBuffer = Buffer.from(a);
	const bBuffer = Buffer.from(b);
	if (aBuffer.length !== bBuffer.length) return false;
	return crypto.timingSafeEqual(aBuffer, bBuffer);
}

export function getApiToken(user: any) {
	const identitySecret = user.hash || user.perministerSubjectId;
	if (typeof identitySecret !== "string" || !identitySecret) return "";
	return crypto
		.createHash("sha256")
		.update(
			user.id +
				identitySecret +
				(process.env.RSS_SECRET || process.env.AWS_SECRET),
		)
		.digest("hex");
}

const authCache = new Map<any, any>();
const AUTH_CACHE_TTL_MS = 60 * 1000;

export function __clearAuthCacheForTests() {
	authCache.clear();
}

export async function authenticateTokenRequest(searchParams: any) {
	const id = searchParams.get("id");
	const token = searchParams.get("token");
	if (!id || !token) return null;

	const cacheKey = `${id.toLowerCase()}:${token}`;
	const now = Date.now();
	const useCache = !perministerAuthEnabled();
	const cached = useCache ? authCache.get(cacheKey) : null;
	if (cached && cached.expiresAt > now) return cached.user;

	const user = await findRecord({
		collectionName: "users",
		query: { id: id.toLowerCase() },
		fields: { id: 1, hash: 1, role: 1, perministerSubjectId: 1 },
	});
	let authenticated =
		user && timingSafeEqual(token, getApiToken(user)) ? user : null;
	if (authenticated && perministerAuthEnabled()) {
		if (!authenticated.perministerSubjectId) {
			authenticated = null;
		} else {
			try {
				const access = await perministerProductAccessForSubject(
					authenticated.perministerSubjectId,
				);
				authenticated =
					access.active && access.role && access.role !== "visitor"
						? { ...authenticated, role: access.role }
						: null;
			} catch {
				authenticated = null;
			}
		}
	} else if (authenticated?.role === "visitor") {
		authenticated = null;
	}

	if (useCache) {
		authCache.set(cacheKey, {
			user: authenticated,
			expiresAt: now + AUTH_CACHE_TTL_MS,
		});
	}
	return authenticated;
}

export function getPositiveInt(value: any, fallback: any, max: any) {
	const parsed = Number.parseInt(value || "", 10);
	const safe = Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
	return Math.min(safe, max);
}

export function getNonNegativeInt(value: any, fallback = 0) {
	const parsed = Number.parseInt(value || "", 10);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}
