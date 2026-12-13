import LinearProgress from "@ui/LinearProgress";
import clsx from "clsx";
import styles from "../Table.module.css";

export function TableStatusMessages({
	numItems,
	loading,
	showLoading,
	showEmpty,
	loadingElement,
	emptyElement,
}: any) {
	return (
		<>
			{!!showLoading && !numItems && loadingElement}
			{!!showEmpty && !loading && emptyElement}
		</>
	);
}

export function TableLoadingBar({ loading }: { loading: boolean }) {
	return (
		<div className={clsx(styles.loader, loading && styles.loading)}>
			<LinearProgress />
		</div>
	);
}
