import { getSafeError } from "@util/api/safeError";
import { roleAuth } from "@util/auth/roles";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import { shouldRedirectStorageFileRead } from "@util/storage/storageRedirect";
import {
	NO_CACHE_HEADERS,
	storageResultResponse,
} from "@util/storage/storageResponse";
import { getDownloadUrl, handleRequest } from "@util/storage/wasabi";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: any) {
	try {
		const url = new URL(request.url);
		let path =
			request.headers.get("path") || url.searchParams.get("path") || "";
		if (path) path = decodeURIComponent(path);

		const user = await getSessionUser(request);
		if (!user || !roleAuth(user.role, "student")) throw "ACCESS_DENIED";

		if (shouldRedirectStorageFileRead(request, url.searchParams)) {
			const downloadUrl = await getDownloadUrl({ path });
			return NextResponse.redirect(downloadUrl, {
				status: 307,
				headers: NO_CACHE_HEADERS,
			});
		}

		const req = {
			method: "GET",
			headers: Object.fromEntries(request.headers.entries()),
			query: Object.fromEntries(url.searchParams.entries()),
		};

		const result = await handleRequest({ req, path });
		return storageResultResponse(result);
	} catch (err: any) {
		return NextResponse.json(
			{ err: getSafeError(err) },
			{ status: getAuthErrorStatus(err), headers: NO_CACHE_HEADERS },
		);
	}
}
