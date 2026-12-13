import clsx from "clsx";
import styles from "../shared.module.css";

function Card({ children, className, ...props }: any) {
	return (
		<div className={clsx(styles.card, className)} {...props}>
			{children}
		</div>
	);
}

export function CardContent({ children, className, ...props }: any) {
	return (
		<div className={clsx(styles.cardContent, className)} {...props}>
			{children}
		</div>
	);
}

export default Card;
