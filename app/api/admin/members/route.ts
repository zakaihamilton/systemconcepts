import { logger as structuredLogger } from "@util/api/logger";
import {
	PerministerApiError,
	perministerMutateProductRoster,
} from "@util/auth/perminister";
import {
	listRetainedLocalUsers,
	productRosterError,
	requireProductRosterManager,
	resolveProductRoleId,
} from "@util/auth/productRoster";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: any) {
	try {
		const { roster } = await requireProductRosterManager(request);
		const retainedLocalUsers = await listRetainedLocalUsers(roster);
		return NextResponse.json(
			{ ...roster, retainedLocalUsers },
			{ headers: { "Cache-Control": "no-store, max-age=0" } },
		);
	} catch (error) {
		structuredLogger.error("product roster read failed", error);
		return productRosterError(error);
	}
}

export async function POST(request: any) {
	try {
		assertSameOrigin(request);
		const body = await request.json();
		if (
			!body ||
			typeof body !== "object" ||
			typeof body.email !== "string" ||
			body.email.length > 320 ||
			!body.email.includes("@")
		) {
			throw new PerministerApiError("INVALID_REQUEST", 400);
		}
		const { token, roster } = await requireProductRosterManager(request);
		const accessRoleId = resolveProductRoleId(roster, body.role);
		const result = await perministerMutateProductRoster(
			token,
			"POST",
			"/api/auth/consumer/product-members",
			{ email: body.email.trim(), accessRoleId },
		);
		return NextResponse.json(result, {
			headers: { "Cache-Control": "no-store, max-age=0" },
		});
	} catch (error) {
		structuredLogger.error("product roster add failed", error);
		return productRosterError(error);
	}
}
