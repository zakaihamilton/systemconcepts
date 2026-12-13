import { buildLibraryTagTree } from "@components/SideBar/LibraryTree/buildLibraryTagTree";
import type { SortableLibraryNode } from "@components/SideBar/LibraryTree/sortLibraryTree";

export function sortLibraryTags(tags: any[], customOrder: Record<string, any>) {
	const tree = buildLibraryTagTree(tags, customOrder, { numberSeparator: "#" });

	// Flatten the tree in depth-first order
	const flattened: any[] = [];
	const flatten = (nodes: SortableLibraryNode[]) => {
		nodes.forEach((node) => {
			if (node._id) {
				flattened.push(node);
			}
			if (node.children && node.children.length > 0) {
				flatten(node.children);
			}
		});
	};
	flatten(tree);

	return flattened;
}
