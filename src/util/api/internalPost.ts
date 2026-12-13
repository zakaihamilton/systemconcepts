import { NO_STORE_HEADERS } from "@util/api/httpHeaders";
import { parseBody } from "@util/api/schemas";
import { NextResponse } from "next/server";
import { internalRequestAuthResponse } from "./internalRequestAuth";

export function internalJsonResponse(body: any, status = 200) {
	return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function handleInternalPost({
	request,
	schema,
	handleBody,
	handleError,
}: {
	request: any;
	schema: any;
	handleBody: (body: any) => Promise<void>;
	handleError: (error: any) => any;
}) {
	const authResponse = internalRequestAuthResponse(request);
	if (authResponse) return authResponse;

	try {
		const body = parseBody(schema, await request.json());
		if (!body) return internalJsonResponse({ ok: false });
		await handleBody(body);
		return internalJsonResponse({ ok: true });
	} catch (error) {
		return handleError(error);
	}
}
