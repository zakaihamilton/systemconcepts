export function createStorageRequest(request: any, body: any) {
	const url = new URL(request.url);
	return {
		method: request.method,
		headers: Object.fromEntries(request.headers.entries()),
		body,
		query: Object.fromEntries(url.searchParams.entries()),
	};
}
