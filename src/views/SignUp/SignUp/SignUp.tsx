import { MainStore } from "@components/Main";
import AccountCircleIcon from "@icons/svg/AccountCircle.svg";
import ArrowBackIcon from "@icons/svg/ArrowBack.svg";
import EmailIcon from "@icons/svg/Email.svg";
import VpnKeyIcon from "@icons/svg/VpnKey.svg";
import Button from "@ui/Button";
import Checkbox from "@ui/Checkbox";
import FormControlLabel from "@ui/FormControlLabel";
import Grid from "@ui/Grid";
import IconButton from "@ui/IconButton";
import LinearProgress from "@ui/LinearProgress";
import Link from "@ui/Link";
import Typography from "@ui/Typography";
import { fetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";
import {
	validateEmail,
	validateField,
	validateId,
	validatePassword,
} from "@util/domain/formValidation";
import { useTranslations } from "@util/domain/translations";
import { setHash, setPath } from "@util/domain/views";
import Input from "@widgets/Input";
import Tooltip from "@widgets/Tooltip";
import clsx from "clsx";
import Cookies from "js-cookie";
import { useState } from "react";
import styles from "../../Account/Account/Account.module.css";
export default function SignUp() {
	const { direction } = MainStore.useState();

	const translations = useTranslations();
	const idState = useState("");
	const firstNameState = useState("");
	const lastNameState = useState("");
	const emailState = useState("");
	const passwordState = useState("");
	const [remember, setRemember] = useState(true);
	const [validate, setValidate] = useState(false);
	const [inProgress, setProgress] = useState(false);
	const [error, setError] = useState("");

	const changeRemember = (event: any) => setRemember(event.target.value);

	const invalidFields =
		validateEmail(emailState[0], translations) ||
		validatePassword(passwordState[0], translations) ||
		validateField(firstNameState[0], translations) ||
		validateField(lastNameState[0], translations) ||
		validateId(idState[0], translations);
	const isInvalid = validate && invalidFields;

	const onSubmit = (event: any) => {
		if (event) {
			event.preventDefault();
		}
		setValidate(true);
		if (!invalidFields && !inProgress) {
			const [id] = idState;
			const [firstName] = firstNameState;
			const [lastName] = lastNameState;
			const [email] = emailState;
			const [password] = passwordState;
			setProgress(true);
			fetchJSON("/api/login", {
				method: "POST",
				body: JSON.stringify({
					action: "register",
					id,
					firstName,
					lastName,
					email,
					password,
				}),
			})
				.then(({ err }: any) => {
					if (err) {
						structuredLogger.error(err);
						throw err;
					}
					setProgress(false);
					setError("");
					setPath("");
				})
				.catch((err) => {
					Cookies.set("id", "");
					Cookies.set("hash", "");
					setError(translations[err] || String(err));
					setProgress(false);
				});
		}
	};

	return (
		<div className={styles.root}>
			<div className={styles.card}>
				{inProgress && <LinearProgress className={styles.progress} />}
				<div className={styles.header}>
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
					<Typography component="h1" className={styles.title}>
						{translations.SIGN_UP}
					</Typography>
				</div>
				{error && <Typography className={styles.error}>{error}</Typography>}
				<form className={styles.form} onSubmit={onSubmit} noValidate>
					<Grid container spacing={2}>
						<Grid size={12}>
							<Input
								state={idState}
								required
								id="username"
								label={translations.ID}
								name="username"
								autoComplete="username"
								helperText={translations.ID_DESCRIPTION}
								validate={validate}
								onValidate={(text: any) => validateId(text, translations)}
								autoFocus
								icon={<AccountCircleIcon />}
								background={true}
							/>
						</Grid>
						<Grid size={{ xs: 12, sm: 6 }}>
							<Input
								state={firstNameState}
								required
								name="fname"
								label={translations.FIRST_NAME}
								id="fname"
								autoComplete="fname"
								validate={validate}
								onValidate={(text: any) => validateField(text, translations)}
								background={true}
							/>
						</Grid>
						<Grid size={{ xs: 12, sm: 6 }}>
							<Input
								state={lastNameState}
								required
								name="lname"
								label={translations.LAST_NAME}
								id="lname"
								autoComplete="lname"
								validate={validate}
								onValidate={(text: any) => validateField(text, translations)}
								background={true}
							/>
						</Grid>
						<Grid size={12}>
							<Input
								state={emailState}
								required
								id="email"
								label={translations.EMAIL_ADDRESS}
								name="email"
								type="email"
								autoComplete="email"
								validate={validate}
								onValidate={(text: any) => validateEmail(text, translations)}
								icon={<EmailIcon />}
								background={true}
							/>
						</Grid>
						<Grid size={12}>
							<Input
								state={passwordState}
								required
								name="password"
								label={translations.PASSWORD}
								type="password"
								id="password"
								autoComplete="current-password"
								validate={validate}
								onValidate={(text: any) => validatePassword(text, translations)}
								icon={<VpnKeyIcon />}
								background={true}
							/>
						</Grid>
						<Grid size={12}>
							<FormControlLabel
								className={clsx(
									styles.checkboxLabel,
									direction === "rtl" && styles.rtlLabel,
								)}
								control={
									<Checkbox
										color="primary"
										value={remember}
										onChange={changeRemember}
									/>
								}
								label={translations.REMEMBER_ME}
							/>
						</Grid>
						<Grid size={12}>
							<Button
								fullWidth
								type="submit"
								variant="contained"
								color="primary"
								className={styles.submit}
								disabled={!!(isInvalid || inProgress)}
							>
								{translations.SIGN_UP}
							</Button>
						</Grid>
						<div className={styles.links}>
							<Link href="#signin">{translations.HAVE_ACCOUNT}</Link>
						</div>
					</Grid>
				</form>
			</div>
		</div>
	);
}
