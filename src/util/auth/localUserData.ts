import {
	DeleteObjectCommand,
	DeleteObjectsCommand,
	ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { revokeAllSessions } from "@util/auth/session";
import { getS3 } from "@util/storage/aws";
import { deleteRecord, getCollection } from "@util/storage/mongo";

export function assertValidLocalUserId(userId: string): string {
	const id = userId.trim().toLowerCase();
	if (!/^[a-z0-9._-]{1,254}$/.test(id) || id.includes("..")) {
		throw "INVALID_USER_ID";
	}
	return id;
}

export async function deleteLocalUserData(userId: string): Promise<void> {
	const id = assertValidLocalUserId(userId);
	const personalCollection = await getCollection({
		collectionName: `fs_${id}`,
	});
	await personalCollection.deleteMany({});

	const bucket = process.env.AWS_BUCKET;
	if (bucket) {
		const s3 = await getS3({});
		const prefix = `personal/${id}/`;
		const objectsToDelete: { Key: string }[] = [];
		let continuationToken: string | undefined;
		do {
			const page = await s3.send(
				new ListObjectsV2Command({
					Bucket: bucket,
					Prefix: prefix,
					ContinuationToken: continuationToken,
				}),
			);
			for (const item of page.Contents ?? []) {
				const key = item.Key;
				if (typeof key === "string" && key.startsWith(prefix)) {
					objectsToDelete.push({ Key: key });
				}
			}
			continuationToken = page.NextContinuationToken;
		} while (continuationToken);

		for (let offset = 0; offset < objectsToDelete.length; offset += 1000) {
			const deleted = await s3.send(
				new DeleteObjectsCommand({
					Bucket: bucket,
					Delete: {
						Objects: objectsToDelete.slice(offset, offset + 1000),
						Quiet: true,
					},
				}),
			);
			if (deleted.Errors?.length) {
				throw new Error("PERSONAL_STORAGE_CLEANUP_FAILED");
			}
		}

		await s3.send(
			new DeleteObjectCommand({ Bucket: bucket, Key: `personal/${id}` }),
		);
	}

	await revokeAllSessions(id);
}

export async function purgeLocalUser(userId: string): Promise<void> {
	const id = assertValidLocalUserId(userId);
	await deleteLocalUserData(id);
	await deleteRecord({ collectionName: "users", query: { id } });
}
