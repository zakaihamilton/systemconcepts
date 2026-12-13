import { getJobatariumMetadataSubmission } from "./jobatariumMetadata";

describe("getJobatariumMetadataSubmission", () => {
	it("includes recording, transcript, and existing tags for a supported session", () => {
		expect(
			getJobatariumMetadataSubmission({
				id: "2026-07-10 Hebrew title",
				group: "lectures",
				year: "2026",
				type: "video",
				files: ["2026-07-10 Hebrew title.vtt"],
				mediaFiles: ["2026-07-10 Hebrew title.mp4"],
				tags: ["תגית קיימת"],
			}),
		).toEqual({
			group: "lectures",
			year: "2026",
			sessionId: "2026-07-10 Hebrew title",
			sourceKey: "lectures/2026/2026-07-10 Hebrew title.mp4",
			transcriptKey: "lectures/2026/2026-07-10 Hebrew title.vtt",
			tags: ["תגית קיימת"],
		});
	});

	it("uses a transcript when no supported recording is available", () => {
		expect(
			getJobatariumMetadataSubmission({
				id: "2026-07-10 Transcript only",
				group: "lectures",
				type: "audio",
				files: ["2026-07-10 Transcript only.txt"],
			}),
		).toMatchObject({
			sourceKey: "lectures/2026/2026-07-10 Transcript only.txt",
			transcriptKey: "lectures/2026/2026-07-10 Transcript only.txt",
		});
	});

	it("ignores image-only sessions and unsupported sessions", () => {
		expect(
			getJobatariumMetadataSubmission({
				id: "2026-07-10 Image",
				group: "lectures",
				year: "2026",
				type: "image",
				files: [],
				mediaFiles: [],
			}),
		).toBeNull();
		expect(
			getJobatariumMetadataSubmission({
				id: "2026-07-10 No source",
				group: "lectures",
				year: "2026",
				type: "video",
				files: [],
				mediaFiles: [],
			}),
		).toBeNull();
	});
});
