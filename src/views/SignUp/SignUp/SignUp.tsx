import EmailIcon from "@icons/svg/Email.svg";
import Link from "@ui/Link";
import {
	validateEmail,
	validateField,
	validateId,
	validatePassword,
} from "@util/domain/formValidation";
import {
	AccountCircleIcon,
	AccountFormShell,
	AccountPasswordInput,
	AccountRememberMe,
	AccountSubmitButton,
	Cookies,
	completeAccountForm,
	createAccountFormErrorHandler,
	Grid,
	Input,
	submitAccountApiRequest,
	useState,
	useTranslations,
} from "@views/Account/accountForms";
import styles from "../../Account/Account/Account.module.css";
export default function SignUp() {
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
	const onSubmitError = (err: any) => {
		Cookies.set("id", "");
		Cookies.set("hash", "");
		onAccountFormError(err);
	};
	const onAccountFormError = createAccountFormErrorHandler(
		translations,
		setError,
		setProgress,
	);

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
			submitAccountApiRequest(
				{
					action: "register",
					id,
					firstName,
					lastName,
					email,
					password,
				},
				() => completeAccountForm(setProgress, setError),
				onSubmitError,
			);
		}
	};

	return (
		<AccountFormShell
			title={translations.SIGN_UP}
			inProgress={inProgress}
			error={error}
		>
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
					<AccountPasswordInput
						state={passwordState}
						name="password"
						label={translations.PASSWORD}
						id="password"
						autoComplete="current-password"
						validate={validate}
						onValidate={(text: any) => validatePassword(text, translations)}
					/>
					<Grid size={12}>
						<AccountRememberMe value={remember} onChange={changeRemember} />
					</Grid>
					<AccountSubmitButton
						type="submit"
						disabled={!!(isInvalid || inProgress)}
					>
						{translations.SIGN_UP}
					</AccountSubmitButton>
					<div className={styles.links}>
						<Link href="#signin">{translations.HAVE_ACCOUNT}</Link>
					</div>
				</Grid>
			</form>
		</AccountFormShell>
	);
}
