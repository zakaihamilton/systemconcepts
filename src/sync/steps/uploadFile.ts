import { logger as structuredLogger } from "@util/api/logger";
import { isBinaryFile, makePath } from "@util/data/path";
import storage from "@util/storage/storage";
import { writeCompressedFile } from "../bundle";
import { addSyncLog } from "../logs";
import { lockMutex } from "../mutex";

type UploadFileOptions = {
	localFile: any;
	createdFolders: Set<any>;
	localPath: any;
	remotePath: any;
	logLabel: string;
	lockRead?: boolean;
};

export async function uploadFile({
	localFile,
	createdFolders,
	localPath,
	remotePath,
	logLabel,
	lockRead = false,
}: UploadFileOptions) {
	const fileBasename = localFile.path;
	const localFilePath = makePath(localPath, fileBasename);
	const isBinary = isBinaryFile(localFilePath);
	const remoteFilePath = makePath(
		remotePath,
		isBinary ? fileBasename : `${fileBasename}.gz`,
	);

	try {
		let content;
		if (lockRead) {
			const unlock = await lockMutex({ id: localFilePath });
			try {
				content = await storage.readFile(localFilePath);
			} finally {
				unlock();
			}
		} else {
			content = await storage.readFile(localFilePath);
		}
		if (!content) return null;

		if (isBinary) {
			await storage.createFolderPath(remoteFilePath);
			await storage.writeFile(remoteFilePath, content);
		} else {
			await writeCompressedFile(
				remoteFilePath,
				JSON.parse(content),
				createdFolders,
			);
		}

		addSyncLog(
			`Uploaded${logLabel}: ${makePath(remotePath, fileBasename)}`,
			"info",
		);
		return localFile;
	} catch (err: any) {
		const failureDescription = logLabel ? "new file" : "file";
		structuredLogger.error(
			`[Sync] Failed to upload ${failureDescription} ${fileBasename}:`,
			err,
		);
		addSyncLog(`Failed to upload${logLabel}: ${fileBasename}`, "error");
		return null;
	}
}
