import { logger as structuredLogger } from "@util/api/logger";
import {
	PerministerApiError,
	perministerMutateProductRoster,
} from "@util/auth/perminister";
import {
	productRosterError,
	requireProductRosterManager,
	resolveProductRoleId,
} from "@util/auth/productRoster";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ memberId: string }> };

function parseMemberId(raw: string) {
	if (raw.startsWith("invitation:")) {
		const invitationId = raw.slice("invitation:".length);
		if (!/^[0-9a-f-]{36}$/i.test(invitationId)) {
			throw new PerministerApiError("INVALID_MEMBER", 400);
		}
		return { kind: "invitation" as const, id: invitationId };
	}
	if (!/^[0-9a-f-]{36}$/i.test(raw)) {
		throw new PerministerApiError("INVALID_MEMBER", 400);
	}
	return { kind: "member" as const, id: raw };
}

export async function PATCH(request: any, { params }: RouteContext) {
	try {
		assertSameOrigin(request);
		const body = await request.json();
		const { memberId: rawId } = await params;
		const member = parseMemberId(rawId);
		const { token, roster } = await requireProductRosterManager(request);
		const accessRoleId = resolveProductRoleId(roster, body?.role);
		const path =
			member.kind === "invitation"
				? `/api/auth/consumer/product-invitations/${encodeURIComponent(member.id)}`
				: `/api/auth/consumer/product-members/${encodeURIComponent(member.id)}`;
		const result = await perministerMutateProductRoster(token, "PATCH", path, {
			accessRoleId,
		});
		return NextResponse.json(result, {
			headers: { "Cache-Control": "no-store, max-age=0" },
		});
	} catch (error) {
		structuredLogger.error("product roster role update failed", error);
		return productRosterError(error);
	}
}

export async function DELETE(request: any, { params }: RouteContext) {
	try {
		assertSameOrigin(request);
		const { memberId: rawId } = await params;
		const member = parseMemberId(rawId);
		const { token } = await requireProductRosterManager(request);
		const path =
			member.kind === "invitation"
				? `/api/auth/consumer/product-invitations/${encodeURIComponent(member.id)}`
				: `/api/auth/consumer/product-members/${encodeURIComponent(member.id)}`;
		const result = await perministerMutateProductRoster(token, "DELETE", path);
		return NextResponse.json(result, {
			headers: { "Cache-Control": "no-store, max-age=0" },
		});
	} catch (error) {
		structuredLogger.error("product roster removal failed", error);
		return productRosterError(error);
	}
}
