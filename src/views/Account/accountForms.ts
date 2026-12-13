export { default as AccountCircleIcon } from "@icons/svg/AccountCircle.svg";
export { default as Grid } from "@ui/Grid";

import { fetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";

export { useTranslations } from "@util/domain/translations";

import { setPath } from "@util/domain/views";

export { default as AccountFormShell } from "@views/Account/AccountFormShell";
export { default as AccountPasswordInput } from "@views/Account/AccountPasswordInput";
export { default as AccountRememberMe } from "@views/Account/AccountRememberMe";
export { default as AccountSubmitButton } from "@views/Account/AccountSubmitButton";
export { default as Input } from "@widgets/Input";
export { default as Cookies } from "js-cookie";
export { useState } from "react";
export { setPath };

function handleAccountFormError(
	err: unknown,
	translations: Record<string, string>,
	setError: (error: string) => void,
	setProgress: (progress: boolean) => void,
) {
	setError(translations[String(err)] || String(err));
	setProgress(false);
}

export function createAccountFormErrorHandler(
	translations: Record<string, string>,
	setError: (error: string) => void,
	setProgress: (progress: boolean) => void,
) {
	return (error: unknown) =>
		handleAccountFormError(error, translations, setError, setProgress);
}

export function createAccountPasswordValidator(translations: any) {
	return (text: string) => {
		if (!text) return translations.EMPTY_PASSWORD;
		if (text.length < 8) return translations.PASSWORD_TOO_SHORT;
		if (text.length > 72) return translations.PASSWORD_TOO_LONG;
		return "";
	};
}

export function validateAccountRequiredField(text: string, translations: any) {
	return text ? "" : translations.EMPTY_FIELD;
}

export function startAccountFormSubmission(
	setValidate: (validate: boolean) => void,
	invalidFields: unknown,
	inProgress: boolean,
) {
	setValidate(true);
	return !invalidFields && !inProgress;
}

export function completeAccountForm(
	setProgress: (progress: boolean) => void,
	setError: (error: string) => void,
) {
	setProgress(false);
	setError("");
	setPath("");
}

export function submitAccountApiRequest(
	payload: Record<string, unknown>,
	onSuccess: () => void,
	onError: (error: any) => void,
) {
	return fetchJSON("/api/login", {
		method: "POST",
		body: JSON.stringify(payload),
	})
		.then(({ err }: any) => {
			if (err) {
				structuredLogger.error(err);
				throw err;
			}
			onSuccess();
		})
		.catch(onError);
}
