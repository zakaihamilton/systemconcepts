export function getWasabiKey(path: string) {
	let key = path.startsWith("/") ? path.substring(1) : path;
	if (key.startsWith("aws/sessions/")) {
		key = key.substring("aws/sessions/".length);
	} else if (key.startsWith("sessions/")) {
		key = key.substring("sessions/".length);
	} else if (key.startsWith("wasabi/")) {
		key = key.substring("wasabi/".length);
	}
	return key;
}
