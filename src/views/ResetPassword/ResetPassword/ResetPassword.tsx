import Typography from "@ui/Typography";
import {
	AccountCircleIcon,
	AccountFormShell,
	AccountPasswordInput,
	AccountRememberMe,
	AccountSubmitButton,
	Cookies,
	createAccountFormErrorHandler,
	createAccountPasswordValidator,
	Grid,
	Input,
	setPath,
	startAccountFormSubmission,
	submitAccountApiRequest,
	useState,
	useTranslations,
	validateAccountRequiredField,
} from "@views/Account/accountForms";
import styles from "../../Account/Account/Account.module.css";
export default function ResetPassword({ path = "" }: any) {
	const translations = useTranslations();
	const idState = useState(Cookies.get("id") || "");
	const newPasswordState = useState("");
	const [remember, setRemember] = useState(true);
	const [validate, setValidate] = useState(false);
	const [inProgress, setProgress] = useState(false);
	const [error, setError] = useState("");
	const [emailSent, setEmailSent] = useState(false);
	const code = path;
	const hasCode = !!code;

	const changeRemember = (event: any) => setRemember(event.target.value);

	const onValidatePassword = createAccountPasswordValidator(translations);
	const onValidateField = (text: string) =>
		validateAccountRequiredField(text, translations);

	const invalidFields =
		(hasCode && onValidatePassword(newPasswordState[0])) ||
		onValidateField(idState[0]);
	const isInvalid = validate && invalidFields;
	const onSubmit = () => {
		if (startAccountFormSubmission(setValidate, invalidFields, inProgress)) {
			const [id] = idState;
			const [newPassword] = newPasswordState;
			setProgress(true);
			submitAccountApiRequest(
				hasCode
					? { action: "reset-confirm", id, newPassword, code }
					: { action: "reset-request", id },
				() => {
					if (hasCode) {
						setProgress(false);
						setError("");
						setEmailSent(false);
						setPath("");
					} else {
						setEmailSent(true);
						setProgress(false);
						setError("");
						setValidate(false);
					}
				},
				createAccountFormErrorHandler(translations, setError, setProgress),
			);
		}
	};

	return (
		<AccountFormShell
			title={
				hasCode ? translations.CHANGE_PASSWORD : translations.RESET_PASSWORD
			}
			inProgress={inProgress}
			error={error}
			notification={
				emailSent && !hasCode ? (
					<Typography className={styles.notification}>
						{translations.RESET_EMAIL_SENT}
					</Typography>
				) : null
			}
		>
			<div className={styles.form}>
				<Grid container spacing={2}>
					<Grid size={12}>
						<Input
							state={idState}
							required
							id="userid"
							label={translations.ID}
							name="userid"
							autoComplete="userid"
							validate={validate}
							onValidate={onValidateField}
							autoFocus
							icon={<AccountCircleIcon />}
							background={true}
						/>
					</Grid>
					{hasCode && (
						<AccountPasswordInput
							state={newPasswordState}
							name="newpassword"
							label={translations.NEW_PASSWORD}
							id="newpassword"
							autoComplete="new-password"
							validate={validate}
							onValidate={onValidatePassword}
							onSubmit={onSubmit}
						/>
					)}
					{hasCode && (
						<Grid size={12}>
							<AccountRememberMe value={remember} onChange={changeRemember} />
						</Grid>
					)}
					<AccountSubmitButton
						disabled={!!(isInvalid || inProgress || (emailSent && !hasCode))}
						onClick={onSubmit}
					>
						{hasCode
							? translations.CHANGE_PASSWORD
							: translations.RESET_PASSWORD}
					</AccountSubmitButton>
				</Grid>
			</div>
		</AccountFormShell>
	);
}
