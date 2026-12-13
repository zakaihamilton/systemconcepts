export function updateFileItems(data: any, updateItem: (item: any) => boolean) {
	let changed = false;
	const applyUpdate = (item: any) => {
		if (updateItem(item)) changed = true;
		return item;
	};

	if (Array.isArray(data)) {
		data = data.map(applyUpdate);
	} else if (data?._id) {
		applyUpdate(data);
	}

	return { data, changed };
}

export function createBatchTagUpdater(
	relevantIds: any[],
	matchesTag: (tag: any) => boolean,
	sourceKey: string,
	destKey: string,
	destValue: any,
) {
	return (item: any) => {
		if (!relevantIds.includes(item._id) || !matchesTag(item)) return false;
		const originalValue = item[sourceKey];
		delete item[sourceKey];
		item[destKey] = destValue || originalValue;
		return true;
	};
}

export function createSyncTagUpdater(changeRecord: any) {
	return (item: any) => {
		const itemChange = changeRecord.changes.find(
			(change: any) => change.id === item._id,
		);
		if (!itemChange) return false;
		itemChange.diffs.forEach((diff: any) => {
			item[diff.key] = diff.new;
		});
		return true;
	};
}
