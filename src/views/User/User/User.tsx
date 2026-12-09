import { MainStore } from "@components/Main";
import roles from "@data/roles";
import AccountCircleIcon from "@icons/svg/AccountCircle.svg";
import ArrowBackIcon from "@icons/svg/ArrowBack.svg";
import EmailIcon from "@icons/svg/Email.svg";
import RecentActorsIcon from "@icons/svg/RecentActors.svg";
import VpnKeyIcon from "@icons/svg/VpnKey.svg";
import Button from "@ui/Button";
import Grid from "@ui/Grid";
import IconButton from "@ui/IconButton";
import LinearProgress from "@ui/LinearProgress";
import Typography from "@ui/Typography";
import { fetchJSON, useFetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";
import {
	validateEmail,
	validateField,
	validateId,
	validatePassword,
} from "@util/domain/formValidation";
import { useTranslations } from "@util/domain/translations";
import { goBackPage, useParentPath } from "@util/domain/views";
import Input from "@widgets/Input";
import Tooltip from "@widgets/Tooltip";
import clsx from "clsx";
import { useState } from "react";
import sharedAccountStyles from "../../Account/Account/Account.module.css";
import styles from "./User.module.css";
export default function User({ path = "" }: any) {
	const { direction } = MainStore.useState();
	const translations = useTranslations();
	const perministerEnabled =
		process.env.NEXT_PUBLIC_PERMINISTER_LOGIN_ENABLED === "true";
	const parentPath = useParentPath();
	const editAccount = parentPath === "#account";
	const [data, setData, loading] = useFetchJSON("/api/users", {
		headers: { id: path },
	});
	const [validate, setValidate] = useState(false);
	const [inProgress, setProgress] = useState(false);
	const [error, setError] = useState("");

	const roleTypeMapping = (item: any) => {
		return {
			...item,
			name: translations[item.name],
		};
	};

	const invalidFields =
		!data ||
		validateEmail(data.email, translations) ||
		validateField(data.firstName, translations) ||
		validateField(data.lastName, translations) ||
		validateId(data.id, translations);
	const isInvalid = validate && invalidFields;

	const onSubmit = () => {
		setValidate(true);
		if (!invalidFields && !inProgress) {
			setProgress(true);
			fetchJSON("/api/users", {
				method: "PUT",
				headers: { id: data.id },
				body: JSON.stringify(data),
			})
				.then(({ err }: any) => {
					if (err) {
						structuredLogger.error(err);
						throw err;
					}
					goBackPage();
					setProgress(false);
					setError("");
				})
				.catch((err) => {
					setError(translations[err] || String(err));
					setProgress(false);
				});
		}
	};

	const onCancel = () => {
		goBackPage();
	};

	const getState = (id: any) => {
		const value = data && data[id];
		const setValue = (value: any) => {
			setData((prev: any) => ({ ...prev, [id]: value }));
		};
		return [value, setValue];
	};

	return (
		<div className={styles.root}>
			<div className={styles.card}>
				{(loading || inProgress) && (
					<LinearProgress className={styles.progress} />
				)}
				<div className={sharedAccountStyles.header}>
					<Tooltip title={translations.BACK} arrow>
						<IconButton
							className={clsx(
								sharedAccountStyles.backButton,
								direction === "rtl" && styles.rtl,
							)}
							onClick={onCancel}
						>
							<ArrowBackIcon />
						</IconButton>
					</Tooltip>
					<Typography component="h1" className={sharedAccountStyles.title}>
						{translations[editAccount ? "EDIT_ACCOUNT" : "USER"]}
					</Typography>
				</div>
				{error && <Typography className={styles.error}>{error}</Typography>}
				<div className={sharedAccountStyles.form}>
					<Grid container spacing={2}>
						{!editAccount && (
							<Grid size={12}>
								<Input
									id="id"
									state={getState("id")}
									label={translations.ID}
									onValidate={(text: any) => validateId(text, translations)}
									validate={validate}
									icon={<AccountCircleIcon />}
									background={true}
								/>
							</Grid>
						)}
						<Grid size={12}>
							<Input
								id="email"
								state={getState("email")}
								label={translations.EMAIL_ADDRESS}
								icon={<EmailIcon />}
								onValidate={(text: any) => validateEmail(text, translations)}
								validate={validate}
								background={true}
							/>
						</Grid>
						<Grid size={{ xs: 12, sm: 6 }}>
							<Input
								id="firstName"
								state={getState("firstName")}
								label={translations.FIRST_NAME}
								onValidate={(text: any) => validateField(text, translations)}
								validate={validate}
								background={true}
							/>
						</Grid>
						<Grid size={{ xs: 12, sm: 6 }}>
							<Input
								id="lastName"
								state={getState("lastName")}
								label={translations.LAST_NAME}
								onValidate={(text: any) => validateField(text, translations)}
								validate={validate}
								background={true}
							/>
						</Grid>
						{!editAccount && !perministerEnabled && (
							<Grid size={12}>
								<Input
									id="role"
									state={getState("role")}
									icon={<RecentActorsIcon />}
									label={translations.ROLE}
									items={roles}
									mapping={roleTypeMapping}
									select={true}
									background={true}
								/>
							</Grid>
						)}
						{!editAccount && (
							<Grid size={12}>
								<Input
									id="password"
									state={getState("password")}
									icon={<VpnKeyIcon />}
									label={translations.PASSWORD}
									type="password"
									background={true}
									onValidate={(text: any) =>
										validatePassword(text, translations)
									}
									validate={validate}
									autoComplete="new-password"
								/>
							</Grid>
						)}
					</Grid>
				</div>
				<div className={styles.actions}>
					<Button
						onClick={onSubmit}
						variant="contained"
						color="primary"
						className={clsx(styles.submit, styles.actionButton)}
						disabled={!!(isInvalid || inProgress || !data)}
					>
						{translations.SAVE}
					</Button>
					<Button
						onClick={onCancel}
						variant="contained"
						className={clsx(styles.secondaryButton, styles.actionButton)}
					>
						{translations.CANCEL}
					</Button>
				</div>
			</div>
		</div>
	);
}
