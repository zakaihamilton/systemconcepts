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
