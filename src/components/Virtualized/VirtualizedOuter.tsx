import type { ReactNode } from "react";

export function VirtualizedOuter({
	outerRef,
	handleScroll,
	className,
	height,
	width,
	externalStyle,
	props,
	children,
}: {
	outerRef: any;
	handleScroll: (event: any) => void;
	className?: string;
	height: number | string;
	width: number | string;
	externalStyle?: React.CSSProperties;
	props: Record<string, unknown>;
	children: ReactNode;
}) {
	return (
		<div
			ref={outerRef}
			onScroll={handleScroll}
			className={className}
			style={{
				position: "relative",
				height,
				width,
				overflow: "auto",
				WebkitOverflowScrolling: "touch",
				willChange: "transform",
				...externalStyle,
			}}
			{...props}
		>
			{children}
		</div>
	);
}

export function renderVirtualizedOuter(
	outerRef: any,
	handleScroll: (event: any) => void,
	className: string | undefined,
	height: number | string,
	width: number | string,
	externalStyle: React.CSSProperties | undefined,
	props: Record<string, unknown>,
	children: ReactNode,
) {
	return (
		<VirtualizedOuter
			outerRef={outerRef}
			handleScroll={handleScroll}
			className={className}
			height={height}
			width={width}
			externalStyle={externalStyle}
			props={props}
		>
			{children}
		</VirtualizedOuter>
	);
}
