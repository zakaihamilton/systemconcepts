import {
	AccountCircleIcon,
	AccountFormShell,
	AccountPasswordInput,
	AccountRememberMe,
	AccountSubmitButton,
	Cookies,
	completeAccountForm,
	createAccountFormErrorHandler,
	createAccountPasswordValidator,
	Grid,
	Input,
	startAccountFormSubmission,
	submitAccountApiRequest,
	useState,
	useTranslations,
	validateAccountRequiredField,
} from "@views/Account/accountForms";
import styles from "../../Account/Account/Account.module.css";
export default function ChangePassword() {
	const translations = useTranslations();
	const idState = useState(Cookies.get("id") || "");
	const oldPasswordState = useState("");
	const newPasswordState = useState("");
	const [remember, setRemember] = useState(true);
	const [validate, setValidate] = useState(false);
	const [inProgress, setProgress] = useState(false);
	const [error, setError] = useState("");

	const changeRemember = (event: any) => setRemember(event.target.value);

	const onValidatePassword = createAccountPasswordValidator(translations);
	const onValidateField = (text: string) =>
		validateAccountRequiredField(text, translations);

	const invalidFields =
		onValidatePassword(oldPasswordState[0]) ||
		onValidatePassword(newPasswordState[0]) ||
		onValidateField(idState[0]);
	const isInvalid = validate && invalidFields;
	const onSubmit = () => {
		if (startAccountFormSubmission(setValidate, invalidFields, inProgress)) {
			const [oldPassword] = oldPasswordState;
			const [newPassword] = newPasswordState;
			setProgress(true);
			submitAccountApiRequest(
				{
					action: "password-change",
					oldPassword,
					newPassword,
				},
				() => completeAccountForm(setProgress, setError),
				createAccountFormErrorHandler(translations, setError, setProgress),
			);
		}
	};

	return (
		<AccountFormShell
			title={translations.CHANGE_PASSWORD}
			inProgress={inProgress}
			error={error}
		>
			<div className={styles.form}>
				<Grid container spacing={2}>
					<Grid size={12}>
						<Input
							state={idState}
							required
							readOnly={Cookies.get("id")}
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
					<AccountPasswordInput
						state={oldPasswordState}
						name="oldpassword"
						label={translations.OLD_PASSWORD}
						id="password"
						autoComplete="current-password"
						validate={validate}
						onValidate={onValidatePassword}
						onSubmit={onSubmit}
					/>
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
					<Grid size={12}>
						<AccountRememberMe value={remember} onChange={changeRemember} />
					</Grid>
					<AccountSubmitButton
						disabled={!!(isInvalid || inProgress)}
						onClick={onSubmit}
					>
						{translations.CHANGE_PASSWORD}
					</AccountSubmitButton>
				</Grid>
			</div>
		</AccountFormShell>
	);
}
