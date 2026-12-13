import { LibraryIcons, LibraryTagKeys } from "@views/Library/Icons";
import { buildLibraryTagTree } from "./buildLibraryTagTree";
import type { SortableLibraryNode } from "./sortLibraryTree";

export type LibraryTreeNode = SortableLibraryNode & {
	Icon?: any;
	children: LibraryTreeNode[];
};

function filterTagsByQuery(tags: any[], filterText: string): any[] {
	if (!filterText) return tags;

	const lowerFilter = filterText.toLowerCase();
	const keysToSearch = [
		...LibraryTagKeys.filter((k) => k !== "author"),
		"number",
	];
	const terms = lowerFilter.split(/\s+/).filter(Boolean);

	return tags.filter((tag) => {
		const values = keysToSearch
			.map((key) => tag[key])
			.filter((v) => v && String(v).trim())
			.map((v) => String(v).toLowerCase());
		const allValues = values.join(" ");

		if (terms.includes("or")) {
			const groups = lowerFilter.split(/\s+or\s+/).filter(Boolean);
			return groups.some((group) => {
				const groupTerms = group.split(/\s+/).filter(Boolean);
				return groupTerms.every((term) => allValues.includes(term));
			});
		}

		return terms.every((term) => allValues.includes(term));
	});
}

/**
 * Filters library tags and constructs a sorted hierarchical tree for sidebar rendering.
 */
export function buildLibraryTree(
	tags: any[],
	filterText: string,
	customOrder: Record<string, any>,
): LibraryTreeNode[] {
	const filteredTags = filterTagsByQuery(tags, filterText);
	return buildLibraryTagTree(filteredTags, customOrder, {
		numberSeparator: ":",
		getIcon: (type) => (LibraryIcons as Record<string, any>)[type],
	}) as LibraryTreeNode[];
}
