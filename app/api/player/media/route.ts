import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getSafeError } from "@util/api/safeError";
import { roleAuth } from "@util/auth/roles";
import { getAuthErrorStatus, getSessionUser } from "@util/auth/session";
import {
	getDownloadUrl as getAwsDownloadUrl,
	validatePathAccess,
} from "@util/storage/aws";
import { getWasabi } from "@util/storage/wasabi";
import { NextResponse } from "next/server";
import { getWasabiKey } from "../storagePath";

export const dynamic = "force-dynamic";

export async function GET(request: any) {
	try {
		const user = await getSessionUser(request);
		if (!user || !roleAuth(user.role, "student")) throw "ACCESS_DENIED";

		const url = new URL(request.url);
		const path = decodeURIComponent(url.searchParams.get("path") || "");
		validatePathAccess(path);
		const isAwsPath = path.replace(/^\//, "").startsWith("aws/");
		const key = getWasabiKey(path);
		validatePathAccess(key);
		const range = request.headers.get("range");

		let sourceUrl;
		if (isAwsPath) {
			sourceUrl = await getAwsDownloadUrl({
				path: `sessions/${key}`,
				expiresIn: 60,
				responseContentDisposition: "inline",
			});
		} else {
			const { client, bucket } = await getWasabi();
			sourceUrl = await getSignedUrl(
				client,
				new GetObjectCommand({
					Bucket: bucket,
					Key: key,
					ResponseContentDisposition: "inline",
				}),
				{ expiresIn: 60 },
			);
		}

		const response = await fetch(sourceUrl, {
			headers: range ? { Range: range } : undefined,
		});
		const headers = new Headers({ "Cache-Control": "no-store" });
		for (const name of [
			"accept-ranges",
			"content-length",
			"content-range",
			"content-type",
			"etag",
			"last-modified",
		]) {
			const value = response.headers.get(name);
			if (value) headers.set(name, value);
		}

		return new NextResponse(response.body, {
			status: response.status,
			headers,
		});
	} catch (err: any) {
		return NextResponse.json(
			{ err: getSafeError(err) },
			{ status: getAuthErrorStatus(err) },
		);
	}
}
