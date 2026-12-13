import { LibraryTagKeys } from "@views/Library/Icons";
import { type SortableLibraryNode, sortLibraryTree } from "./sortLibraryTree";

type LibraryTagNode = SortableLibraryNode & { Icon?: any };

export function buildLibraryTagTree(
	tags: any[],
	customOrder: Record<string, any>,
	{
		numberSeparator,
		getIcon,
	}: {
		numberSeparator: string;
		getIcon?: (type: string) => any;
	},
): LibraryTagNode[] {
	const root: LibraryTagNode = { id: "root", name: "Library", children: [] };

	for (const tag of tags || []) {
		let currentLevel = root.children;
		const levels = LibraryTagKeys.map((key) => ({ key, value: tag[key] }))
			.filter((item) => item.value && String(item.value).trim())
			.map((item) => ({ key: item.key, value: String(item.value).trim() }));
		if (levels.length === 0) continue;

		const pathIds: string[] = [];
		levels.forEach((levelItem, index) => {
			const { key: type, value: name } = levelItem;
			const isHead = index < levels.length - 1;
			const nodeNumber = !isHead && tag.number ? tag.number : null;
			const idSuffix = nodeNumber ? `${numberSeparator}${nodeNumber}` : "";
			pathIds.push(name + idSuffix);
			const id = pathIds.join("|");
			const existingNode = currentLevel.find(
				(candidate) => candidate.id === id,
			);
			const node = existingNode || {
				id,
				name,
				type,
				...(getIcon ? { Icon: getIcon(type) } : {}),
				children: [],
				...(!isHead ? { ...tag, _id: tag._id, number: tag.number } : {}),
			};
			if (!existingNode) {
				currentLevel.push(node);
			}
			currentLevel = node.children;
		});
	}

	return sortLibraryTree(root.children, customOrder);
}
