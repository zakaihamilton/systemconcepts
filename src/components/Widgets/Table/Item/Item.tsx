import { useStyles } from "@util/browser/styles";
import Tooltip from "@widgets/Tooltip";
import clsx from "clsx";
import { memo } from "react";
import { getTableColumnData } from "../columnData";
import styles from "./Item.module.css";

// Performance optimization: Custom comparator to handle 'style' prop stability.
// The 'style' prop from react-window often changes reference but contains the same values.
// This prevents unnecessary re-renders of table cells when selection changes or during non-layout updates.
function arePropsEqual(prev: any, next: any) {
	if (prev === next) return true;
	const keysA = Object.keys(prev);
	const keysB = Object.keys(next);
	if (keysA.length !== keysB.length) return false;

	for (const key of keysA) {
		if (key === "style") {
			const styleA = prev.style || {};
			const styleB = next.style || {};
			if (styleA === styleB) continue;
			const sKeysA = Object.keys(styleA);
			const sKeysB = Object.keys(styleB);
			if (sKeysA.length !== sKeysB.length) return false;
			for (const sKey of sKeysA) {
				if (styleA[sKey] !== styleB[sKey]) return false;
			}
		} else {
			if (prev[key] !== next[key]) return false;
		}
	}
	return true;
}

function ItemWidget({
	className = "",
	separator,
	viewMode,
	selected: selectedItem,
	columns,
	rowClick,
	item,
	index,
	style: itemStyle,
	renderColumn: renderItemColumn,
	alignItems: itemAlignItems,
	justifyContent: itemJustifyContent,
	...itemProps
}: any) {
	const cells = (columns || []).filter(Boolean).map((column: any) => {
		const columnData = getTableColumnData(
			column,
			item,
			viewMode,
			renderItemColumn,
		);
		return (
			<div
				dir={columnData.dir}
				style={{ ...columnData.columnStyle, ...columnData.viewModeStyle }}
				onClick={
					columnData.onClick ? () => columnData.onClick(item) : undefined
				}
				className={clsx(
					styles.cell,
					columnData.padding && styles.padding,
					columnData.onSelectable &&
						columnData.onSelectable(item) &&
						styles.selectable,
					columnData.isSelected && styles.selected,
					columnData.isSelected && columnData.selectedClassName,
					columnData.ellipsis && styles.ellipsis,
					!columnData.align && styles.defaultAlign,
					columnData.viewModeClassName,
					styles[viewMode],
				)}
				key={columnData.columnId}
				{...columnData.viewModeProps}
			>
				{!!columnData.ellipsis && (
					<Tooltip title={item[columnData.ellipsis]}>
						<div className={styles.ellipsisText}>{columnData.value}</div>
					</Tooltip>
				)}
				{!columnData.ellipsis && columnData.value}
			</div>
		);
	});
	const onClick = (event: any) => {
		rowClick(event, item);
	};
	const classes = useStyles(styles, {
		item: true,
		separator,
		hover: !!rowClick,
		selected: selectedItem,
		even: index % 2 === 0,
	});
	const layoutStyle = {
		...(itemAlignItems && { alignItems: itemAlignItems }),
		...(itemJustifyContent && { justifyContent: itemJustifyContent }),
	};
	return (
		<div
			className={styles.root}
			style={{ ...itemStyle, "--group-color": item.color }}
		>
			<div
				className={classes + " " + className}
				style={layoutStyle}
				{...(rowClick && { onClick })}
				{...itemProps}
			>
				{cells}
			</div>
		</div>
	);
}

export default memo(ItemWidget, arePropsEqual);
