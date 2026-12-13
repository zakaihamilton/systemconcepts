import TableCell from "@ui/TableCell";
import TableRow from "@ui/TableRow";
import { useStyles } from "@util/browser/styles";
import clsx from "clsx";
import { getTableColumnData } from "../columnData";
import styles from "./Row.module.css";

export default function Row({
	className = "",
	separator,
	viewMode,
	index,
	selected: selectedRow,
	rowHeight,
	columns,
	rowClick,
	item,
	style = {},
	renderColumn,
	alignItems,
	justifyContent,
	...props
}: any) {
	const cells = (columns || []).filter(Boolean).map((column: any) => {
		const columnData = getTableColumnData(column, item, viewMode, renderColumn);
		return (
			<TableCell
				dir={columnData.dir}
				align={columnData.align}
				onClick={
					columnData.onClick ? () => columnData.onClick(item) : undefined
				}
				padding="none"
				classes={{
					root: clsx(
						styles.cell,
						separator && styles.separator,
						!columnData.align && styles.defaultAlign,
					),
				}}
				style={{
					height: rowHeight,
					...columnData.viewModeStyle,
					...columnData.columnProps.style,
					"--group-color": item.color,
				}}
				key={columnData.columnId}
				{...columnData.viewModeProps}
				{...columnData.otherColumnProps}
			>
				<div
					className={clsx(
						styles.cellContent,
						columnData.padding && styles.padding,
						!columnData.align && styles.defaultAlign,
						columnData.onSelectable &&
							columnData.onSelectable(item) &&
							styles.selectable,
						columnData.isSelected && styles.selected,
						columnData.isSelected && columnData.selectedClassName,
						columnData.viewModeClassName,
					)}
				>
					{columnData.value}
				</div>
			</TableCell>
		);
	});
	const onClick = (event: any) => {
		rowClick(event, item);
	};
	const classes = useStyles(styles, {
		root: true,
		separator,
		hover: !!rowClick,
		selected: selectedRow,
		even: index % 2 === 0,
	});
	return (
		<TableRow
			selected={selectedRow}
			className={classes + " " + className}
			style={{
				minHeight: rowHeight,
				height: rowHeight,
				maxHeight: rowHeight,
				...(alignItems && { alignItems }),
				...(justifyContent && { justifyContent }),
				"--group-color": item.color,
				...style,
			}}
			{...(rowClick && { hover: true, onClick })}
			{...props}
		>
			{cells}
		</TableRow>
	);
}
