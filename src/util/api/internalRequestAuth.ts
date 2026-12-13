import { NO_STORE_HEADERS } from "@util/api/httpHeaders";
import { NextResponse } from "next/server";

export function isInternalRequestAuthorized(request: any) {
	const internalKey = request.headers.get("x-internal-key");
	const expectedKey = process.env.AWS_SECRET;
	return Boolean(internalKey && expectedKey && internalKey === expectedKey);
}

export function internalRequestAuthResponse(request: any) {
	if (isInternalRequestAuthorized(request)) return null;
	return new NextResponse(null, { status: 403, headers: NO_STORE_HEADERS });
}
