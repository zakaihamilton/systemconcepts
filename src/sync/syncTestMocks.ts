export function createStorageMock() {
	return {
		__esModule: true,
		default: {
			readFile: jest.fn(),
			createFolderPath: jest.fn(),
			writeFile: jest.fn(),
		},
	};
}

export function createCookieMock() {
	return {
		__esModule: true,
		default: { get: jest.fn() },
	};
}
