type FormValidationMessages = Record<string, string>;

export function validateEmail(text: any, translations: FormValidationMessages) {
	let error = "";
	const emailPattern =
		/[a-zA-Z0-9]+[\.]?([a-zA-Z0-9]+)?[\@][a-z]{3,25}[\.][a-z]{2,5}/g;
	if (!text) {
		error = translations.EMPTY_EMAIL;
	} else if (!emailPattern.test(text)) {
		error = translations.BAD_EMAIL;
	}
	return error;
}

export function validatePassword(
	text: any,
	translations: FormValidationMessages,
) {
	let error = "";
	if (!text) {
		error = translations.EMPTY_PASSWORD;
	} else if (text.length < 8) {
		error = translations.PASSWORD_TOO_SHORT;
	} else if (text.length > 72) {
		error = translations.PASSWORD_TOO_LONG;
	}
	return error;
}

export function validateField(text: any, translations: FormValidationMessages) {
	let error = "";
	if (!text) {
		error = translations.EMPTY_FIELD;
	}
	return error;
}

export function validateId(text: any, translations: FormValidationMessages) {
	let error = "";
	if (!text) {
		error = translations.EMPTY_FIELD;
	} else if (!text.match(/^[a-z0-9\-_]+$/i)) {
		error = translations.BAD_ID;
	}
	return error;
}
