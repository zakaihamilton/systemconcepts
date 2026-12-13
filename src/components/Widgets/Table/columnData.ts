export function getTableColumnData(
	column: any,
	item: any,
	viewMode: any,
	renderColumn: any,
) {
	const {
		id: columnId,
		dir,
		align,
		padding = true,
		viewModes = {},
		onSelectable,
		onClick,
		selected,
		ellipsis,
		columnProps = {},
		style: columnStyle,
		...otherColumnProps
	} = column;
	const {
		className: viewModeClassName = "",
		selectedClassName = "",
		style: viewModeStyle = {},
		...viewModeProps
	} = viewModes[viewMode] || {};
	return {
		columnId,
		dir,
		align,
		padding,
		onSelectable,
		onClick,
		selectedClassName,
		viewModeClassName,
		viewModeStyle,
		viewModeProps,
		ellipsis,
		columnProps,
		columnStyle,
		otherColumnProps,
		value: renderColumn ? renderColumn(columnId, item) : item[columnId],
		isSelected: selected && selected(item),
	};
}
