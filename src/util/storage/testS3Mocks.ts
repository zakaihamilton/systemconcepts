export function createS3ClientMock(extraCommands: string[] = []) {
	const commandNames = [
		"GetObjectCommand",
		"HeadObjectCommand",
		"ListObjectsV2Command",
		...extraCommands,
	];
	const commandMocks = Object.fromEntries(
		commandNames.map((commandName) => [
			commandName,
			jest.fn().mockImplementation((params: any) => ({
				commandName,
				...params,
			})),
		]),
	);
	return {
		S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
		...commandMocks,
	};
}
