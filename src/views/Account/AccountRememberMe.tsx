import { MainStore } from "@components/Main";
import Checkbox from "@ui/Checkbox";
import FormControlLabel from "@ui/FormControlLabel";
import { useTranslations } from "@util/domain/translations";
import clsx from "clsx";
import styles from "./Account/Account.module.css";

type AccountRememberMeProps = {
	value: boolean;
	checked?: boolean;
	onChange: (event: any) => void;
};

export default function AccountRememberMe({
	value,
	checked,
	onChange,
}: AccountRememberMeProps) {
	const { direction } = MainStore.useState();
	const translations = useTranslations();

	return (
		<FormControlLabel
			className={clsx(
				styles.checkboxLabel,
				direction === "rtl" && styles.rtlLabel,
			)}
			control={
				<Checkbox
					color="primary"
					value={value}
					checked={checked}
					onChange={onChange}
				/>
			}
			label={translations.REMEMBER_ME}
		/>
	);
}
