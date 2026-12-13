export function createApiCacheEdgeMock() {
	return { readApiCacheEdge: jest.fn() };
}

export function createApiLoggerMock() {
	return {
		logger: {
			debug: jest.fn(),
			error: jest.fn(),
			info: jest.fn(),
			warn: jest.fn(),
		},
	};
}

export function createSessionAuthMock(scope: string) {
	return {
		getSessionUser: jest.fn().mockName(`${scope}:getSessionUser`),
		getAuthErrorStatus: jest
			.fn((error: any, fallback = 403) =>
				error === "AUTHENTICATION_REQUIRED" ? 401 : fallback,
			)
			.mockName(`${scope}:getAuthErrorStatus`),
	};
}

export function createRoleAuthMock(scope: string) {
	return { roleAuth: jest.fn().mockName(`${scope}:roleAuth`) };
}

export function createSafeErrorMock(scope: string) {
	return {
		getSafeError: jest
			.fn((error: any) => String(error?.message || error))
			.mockName(`${scope}:getSafeError`),
	};
}

export function createCookieRequest(url: any, cookie = "id=user; hash=secret") {
	return {
		url,
		headers: {
			get: (name: any) => (name.toLowerCase() === "cookie" ? cookie : null),
		},
	};
}
