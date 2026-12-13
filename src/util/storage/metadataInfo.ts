import { HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

export async function getStorageMetadata({
	path,
	key,
	bucket,
	send,
}: {
	path: string;
	key: string;
	bucket: string;
	send: (command: any) => Promise<any>;
}) {
	try {
		const headResponse = await send(
			new HeadObjectCommand({ Bucket: bucket, Key: key }),
		);
		return {
			type: headResponse.ContentType,
			name: path.split("/").pop(),
			size: headResponse.ContentLength,
			date: headResponse.LastModified?.valueOf(),
		};
	} catch {
		try {
			const listResponse = await send(
				new ListObjectsV2Command({
					Bucket: bucket,
					Delimiter: "/",
					Prefix: key ? `${key}/` : "",
					MaxKeys: 1,
				}),
			);
			if (
				(listResponse.Contents && listResponse.Contents.length > 0) ||
				(listResponse.CommonPrefixes && listResponse.CommonPrefixes.length > 0)
			) {
				return {
					type: "application/x-directory",
					name: path.split("/").pop(),
				};
			}
		} catch {
			// Treat lookup failures as missing metadata.
		}
	}
	return null;
}
