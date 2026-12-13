import "../sessionsTestSetup";
import { act, waitFor } from "@testing-library/react";
import { useGroups } from "@util/domain/groups";
import { compactLegacySessionThumbnails } from "@util/domain/sessionCompaction";
import storage from "@util/storage/storage";
import { SessionsStore, useSessions } from "../sessions";
import {
	createSessionsTestHarness,
	mockSessionsStorageFiles,
} from "../sessionsTestSetup";

const { getSessionsState, renderHarness, resetSessionsTestState } =
	createSessionsTestHarness(
		useSessions,
		SessionsStore,
		useGroups,
		compactLegacySessionThumbnails,
		storage,
	);

async function expectFilteredSessions(expectedIds: string[]) {
	renderHarness();
	await waitFor(() => {
		const [items] = getSessionsState();
		expect(items.map((item: any) => item.id).sort()).toEqual(
			[...expectedIds].sort(),
		);
	});
}

const SESSIONS = [
	{
		id: "s1",
		group: "american",
		year: "2024",
		type: "video",
		thumbnail: "img1.jpg",
		summary: { path: "s1.md" },
		tags: ["tag1"],
		position: 10,
		hasDuration: true,
		isHebrew: false,
	},
	{
		id: "s2",
		group: "hebrew",
		year: "2023",
		type: "audio",
		thumbnail: null,
		summary: null,
		tags: [],
		position: 0,
		hasDuration: false,
		isHebrew: true,
	},
	{
		id: "s3",
		group: "american",
		year: "2024",
		type: "image",
		thumbnail: "img3.jpg",
		summary: null,
		tags: [],
		position: 0,
		hasDuration: false,
		isHebrew: false,
	},
];

describe("useSessions filtering and toolbar", () => {
	beforeEach(resetSessionsTestState);

	describe("filtering", () => {
		beforeEach(() => {
			SessionsStore.update((s) => {
				s.sessions = SESSIONS;
			});
		});

		it("filters by group", async () => {
			SessionsStore.update((s) => {
				s.groupFilter = ["hebrew"];
			});
			await expectFilteredSessions(["s2"]);
		});

		it("filters by year", async () => {
			SessionsStore.update((s) => {
				s.yearFilter = ["2023"];
			});
			await expectFilteredSessions(["s2"]);
		});

		it.each([
			["image", ["s3"]],
			["exclude_image_only", ["s1", "s2"]],
			["with_thumbnail", ["s1", "s3"]],
			["without_thumbnail", ["s2"]],
			["with_summary", ["s1"]],
			["with_tags", ["s1"]],
			["without_position", ["s2", "s3"]],
			["with_hebrew", ["s2"]],
			["with_duration", ["s1"]],
			["without_summary", ["s2", "s3"]],
			["without_tags", ["s2", "s3"]],
			["with_position", ["s1"]],
			["without_duration", ["s2", "s3"]],
			["with_english", ["s1", "s3"]],
		] as const)("filters by type %s", async (typeFilter, expectedIds) => {
			SessionsStore.update((s) => {
				s.typeFilter = [typeFilter];
			});
			renderHarness();
			await waitFor(() => {
				const [items] = getSessionsState();
				expect(items.map((i: any) => i.id).sort()).toEqual(
					[...expectedIds].sort(),
				);
			});
		});

		it("returns unfiltered sessions when filterSessions option is false", async () => {
			SessionsStore.update((s) => {
				s.groupFilter = ["hebrew"];
			});
			renderHarness({ options: { filterSessions: false } });
			await waitFor(() => {
				const [items] = getSessionsState();
				expect(items).toHaveLength(3);
			});
		});
	});

	describe("toolbar and UI interactions", () => {
		it("registers a filter toolbar item that toggles the filter dialog", async () => {
			const { useToolbar } = require("@components/Toolbar");
			renderHarness();
			await waitFor(() => expect(useToolbar).toHaveBeenCalled());
			const toolbarArgs = asMock(useToolbar).mock.calls.at(-1)[0];
			expect(toolbarArgs.id).toBe("Sessions");
			const filterItem = toolbarArgs.items.find(
				(item: any) => item.id === "filter",
			);
			expect(filterItem).toBeDefined();

			await act(async () => {
				filterItem.onClick();
			});

			expect(SessionsStore.getRawState().showFilterDialog).toBe(true);
			expect(SessionsStore.getRawState().filterBarManuallyEnabled).toBe(true);
		});

		it("hides the filter dialog automatically once filters are cleared and it was not manually enabled", async () => {
			SessionsStore.update((s) => {
				s.showFilterDialog = true;
				s.filterBarManuallyEnabled = false;
				s.groupFilter = [];
				s.typeFilter = [];
				s.yearFilter = [];
			});
			renderHarness();
			await waitFor(() => {
				expect(SessionsStore.getRawState().showFilterDialog).toBe(false);
			});
		});

		it("builds groupsItems with click handlers that toggle the group filter", async () => {
			mockSessionsStorageFiles(storage, ["/local/sync/groups.json"], {
				"/local/sync/groups.json": JSON.stringify({
					groups: [{ name: "american" }, { name: "hebrew" }],
				}),
			});
			renderHarness();

			await waitFor(() => {
				expect(SessionsStore.getRawState().groups).toHaveLength(2);
			});
			const { useToolbar } = require("@components/Toolbar");
			await waitFor(() => expect(useToolbar).toHaveBeenCalled());
			const toolbarArgs = asMock(useToolbar).mock.calls.at(-1)[0];
			const groupsItems = toolbarArgs.depends[1];
			const americanItem = groupsItems.find(
				(item: any) => item.id === "american",
			);
			expect(americanItem).toBeDefined();
			act(() => {
				SessionsStore.update((s) => {
					s.groupFilter = ["american"];
				});
			});
			await act(async () => {
				americanItem.onClick();
			});
			expect(SessionsStore.getRawState().groupFilter).toEqual([]);
			await act(async () => {
				americanItem.onClick();
			});
			expect(SessionsStore.getRawState().groupFilter).toEqual(["american"]);
		});
	});
});
