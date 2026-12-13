import Button from "@ui/Button";
import Grid from "@ui/Grid";
import type { MouseEventHandler, ReactNode } from "react";
import styles from "./Account/Account.module.css";

type AccountSubmitButtonProps = {
	children: ReactNode;
	disabled: boolean;
	type?: "button" | "submit";
	onClick?: MouseEventHandler<HTMLButtonElement>;
};

export default function AccountSubmitButton({
	children,
	disabled,
	type,
	onClick,
}: AccountSubmitButtonProps) {
	return (
		<Grid size={12}>
			<Button
				fullWidth
				type={type}
				variant="contained"
				color="primary"
				className={styles.submit}
				disabled={disabled}
				onClick={onClick}
			>
				{children}
			</Button>
		</Grid>
	);
}
