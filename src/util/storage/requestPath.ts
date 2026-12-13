import { validatePathAccess } from "./aws/pathSecurity";

export function resolveStorageRequestPath(path: any, headers: any) {
	const currentPath =
		path !== undefined
			? path
			: headers.path
				? decodeURIComponent(headers.path)
				: headers.path;
	if (currentPath) validatePathAccess(currentPath);
	return currentPath;
}
