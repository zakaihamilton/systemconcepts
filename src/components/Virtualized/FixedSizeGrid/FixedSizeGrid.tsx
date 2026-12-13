import {
	type CSSProperties,
	forwardRef,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import { renderVirtualizedOuter } from "../VirtualizedOuter";

const FixedSizeGrid = forwardRef<any, any>(
	(
		{
			children: Component,
			className,
			columnCount,
			columnWidth,
			rowCount,
			rowHeight,
			height,
			width,
			itemData,
			onScroll,
			initialScrollTop = 0,
			overscanRowCount = 1,
			overscanColumnCount = 0,
			style: externalStyle,
			...props
		}: any,
		ref,
	) => {
		const [scrollTop, setScrollTop] = useState(initialScrollTop);
		const [scrollLeft, setScrollLeft] = useState(0);
		const outerRef = useRef<HTMLDivElement>(null);

		useImperativeHandle(ref, () => ({
			scrollTo: ({ scrollLeft: left, scrollTop: top }: any) => {
				if (outerRef.current) {
					if (typeof left === "number") outerRef.current.scrollLeft = left;
					if (typeof top === "number") outerRef.current.scrollTop = top;
				}
			},
		}));

		const handleScroll = useCallback(
			(event: any) => {
				const { scrollTop: top, scrollLeft: left } = event.currentTarget;
				setScrollTop(top);
				setScrollLeft(left);
				if (onScroll) {
					onScroll({
						scrollTop: top,
						scrollLeft: left,
						scrollUpdateWasRequested: false,
					});
				}
			},
			[onScroll],
		);

		// Initial scroll top
		useEffect(() => {
			if (initialScrollTop !== 0 && outerRef.current) {
				outerRef.current.scrollTop = initialScrollTop;
			}
		}, [initialScrollTop]);

		const startRow = Math.max(
			0,
			Math.floor(scrollTop / rowHeight) - overscanRowCount,
		);
		const stopRow = Math.min(
			rowCount - 1,
			Math.ceil((scrollTop + height) / rowHeight) + overscanRowCount,
		);

		const startColumn = Math.max(
			0,
			Math.floor(scrollLeft / columnWidth) - overscanColumnCount,
		);
		const stopColumn = Math.min(
			columnCount - 1,
			Math.ceil((scrollLeft + width) / columnWidth) + overscanColumnCount,
		);

		const items = [];
		for (let rowIndex = startRow; rowIndex <= stopRow; rowIndex++) {
			for (
				let columnIndex = startColumn;
				columnIndex <= stopColumn;
				columnIndex++
			) {
				const style = {
					position: "absolute",
					left: columnIndex * columnWidth,
					top: rowIndex * rowHeight,
					width: columnWidth,
					height: rowHeight,
				};
				items.push(
					<Component
						key={`${rowIndex}-${columnIndex}`}
						rowIndex={rowIndex}
						columnIndex={columnIndex}
						style={style}
						data={itemData}
					/>,
				);
			}
		}

		const containerStyle: CSSProperties = {
			position: "relative",
			height: rowCount * rowHeight,
			width: columnCount * columnWidth,
			pointerEvents: "auto" as const,
		};

		return renderVirtualizedOuter(
			outerRef,
			handleScroll,
			className,
			height,
			width,
			externalStyle,
			props,
			<div style={containerStyle}>{items}</div>,
		);
	},
);

FixedSizeGrid.displayName = "FixedSizeGrid";

export default FixedSizeGrid;
