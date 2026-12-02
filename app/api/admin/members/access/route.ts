import { logger as structuredLogger } from "@util/api/logger";
import {
	isPerministerSessionToken,
	perministerProductManagerAccess,
} from "@util/auth/perminister";
import { productRosterError } from "@util/auth/productRoster";
import { getSessionUser } from "@util/auth/session";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: any) {
	try {
		const token = request.cookies?.get("session")?.value;
		if (!token || !isPerministerSessionToken(token)) {
			return NextResponse.json(
				{ canManage: false },
				{ headers: { "Cache-Control": "no-store, max-age=0" } },
			);
		}
		await getSessionUser(request);
		const canManage = await perministerProductManagerAccess(token);
		return NextResponse.json(
			{ canManage },
			{ headers: { "Cache-Control": "no-store, max-age=0" } },
		);
	} catch (error) {
		structuredLogger.error("product roster access check failed", error);
		return productRosterError(error);
	}
}
