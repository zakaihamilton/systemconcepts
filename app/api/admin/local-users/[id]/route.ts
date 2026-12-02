import { logger as structuredLogger } from "@util/api/logger";
import {
	assertValidLocalUserId,
	purgeLocalUser,
} from "@util/auth/localUserData";
import { perministerProductRoster } from "@util/auth/perminister";
import {
	localUserMatchesMember,
	productRosterError,
	requireProductRosterManager,
} from "@util/auth/productRoster";
import { assertSameOrigin } from "@util/auth/requestSecurity";
import { findRecord } from "@util/storage/mongo";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: any, { params }: RouteContext) {
	try {
		assertSameOrigin(request);
		const { id: rawId } = await params;
		const id = assertValidLocalUserId(rawId);
		const { token, roster } = await requireProductRosterManager(request);
		const user = await findRecord({ collectionName: "users", query: { id } });
		if (!user) {
			return NextResponse.json(
				{ err: "LOCAL_USER_NOT_FOUND" },
				{ status: 404, headers: { "Cache-Control": "no-store, max-age=0" } },
			);
		}
		if (roster.members.some((member) => localUserMatchesMember(user, member))) {
			return NextResponse.json(
				{ err: "ACTIVE_PRODUCT_MEMBER_DATA_RETAINED" },
				{ status: 409, headers: { "Cache-Control": "no-store, max-age=0" } },
			);
		}
		// Re-read from Perminister immediately before purging to fail closed if access changed.
		const currentRoster = await perministerProductRoster(token);
		if (
			currentRoster.members.some((member) =>
				localUserMatchesMember(user, member),
			)
		) {
			return NextResponse.json(
				{ err: "ACTIVE_PRODUCT_MEMBER_DATA_RETAINED" },
				{ status: 409, headers: { "Cache-Control": "no-store, max-age=0" } },
			);
		}
		await purgeLocalUser(id);
		return NextResponse.json(
			{ purged: true },
			{ headers: { "Cache-Control": "no-store, max-age=0" } },
		);
	} catch (error) {
		structuredLogger.error("retained local user purge failed", error);
		return productRosterError(error);
	}
}
