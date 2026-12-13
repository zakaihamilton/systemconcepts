import { NextResponse } from "next/server";

export const NO_CACHE_HEADERS = {
	"Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
	Pragma: "no-cache",
	Expires: "0",
};

export function storageResultResponse(result: any) {
	const headers = new Headers(NO_CACHE_HEADERS);
	if (Buffer.isBuffer(result)) {
		const bytes = result.buffer.slice(
			result.byteOffset,
			result.byteOffset + result.byteLength,
		) as ArrayBuffer;
		return new NextResponse(bytes, { status: 200, headers });
	}
	if (typeof result === "object") {
		return NextResponse.json(result, { status: 200, headers });
	}
	return new NextResponse(result, { status: 200, headers });
}
