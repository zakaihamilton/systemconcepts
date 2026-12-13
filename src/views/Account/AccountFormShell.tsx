import { MainStore } from "@components/Main";
import ArrowBackIcon from "@icons/svg/ArrowBack.svg";
import IconButton from "@ui/IconButton";
import LinearProgress from "@ui/LinearProgress";
import Typography from "@ui/Typography";
import { useTranslations } from "@util/domain/translations";
import { setHash } from "@util/domain/views";
import Tooltip from "@widgets/Tooltip";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./Account/Account.module.css";

type AccountFormShellProps = {
	children: ReactNode;
	title: string;
	inProgress: boolean;
	error: string;
	notification?: ReactNode;
	showBack?: boolean;
};

export default function AccountFormShell({
	children,
	title,
	inProgress,
	error,
	notification,
	showBack = true,
}: AccountFormShellProps) {
	const { direction } = MainStore.useState();
	const translations = useTranslations();

	return (
		<div className={styles.root}>
			<div className={styles.card}>
				{inProgress && <LinearProgress className={styles.progress} />}
				<div className={styles.header}>
					{showBack && (
						<Tooltip title={translations.BACK} arrow>
							<IconButton
								className={clsx(
									styles.backButton,
									direction === "rtl" && styles.rtl,
								)}
								onClick={() => setHash("account")}
								aria-label={translations.BACK}
							>
								<ArrowBackIcon />
							</IconButton>
						</Tooltip>
					)}
					<Typography component="h1" className={styles.title}>
						{title}
					</Typography>
				</div>
				{error && <Typography className={styles.error}>{error}</Typography>}
				{notification}
				{children}
			</div>
		</div>
	);
}
