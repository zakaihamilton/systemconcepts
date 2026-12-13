import storage from "@util/storage/storage";
import { resolveSessionMetadata } from "./resolveSessionMetadata";

jest.mock("@util/storage/storage", () => ({
	__esModule: true,
	default: { readFile: jest.fn() },
}));

describe("resolveSessionMetadata generated English sidecar", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("applies the generated English summary and tags during targeted refresh", async () => {
		(storage.readFile as jest.Mock).mockResolvedValue(
			JSON.stringify({
				summaryText: "An English summary.",
				tags: ["education", "learning"],
				language: "en",
			}),
		);
		const id = "2026-07-10 שיעור לדוגמה";
		const session = await resolveSessionMetadata({
			id,
			name: "lectures",
			yearName: "2026",
			cachedYearSessions: [],
			wasabiFilesMap: {
				[id]: [
					{ name: `${id}.mp4`, path: `/aws/sessions/lectures/2026/${id}.mp4` },
					{
						name: `${id}.english.json`,
						path: `/aws/sessions/lectures/2026/${id}.english.json`,
					},
				],
			},
			digitalOceanFilesMap: {},
			sessionTagsMap: {},
			sessionDurationMap: {},
			sessionSummariesMap: {},
			sessionTranscriptionMap: {},
		});

		expect(session).toMatchObject({
			id,
			summaryText: "An English summary.",
			tags: ["education", "learning"],
		});
	});
});
