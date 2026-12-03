const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A lookup key that folds dot aliases for personal Gmail addresses only. */
export function emailIdentityKey(value: string): string {
	const normalized = value.trim().toLowerCase();
	const atIndex = normalized.lastIndexOf("@");
	if (atIndex <= 0) return normalized;

	const localPart = normalized.slice(0, atIndex);
	const domain = normalized.slice(atIndex + 1);
	if (!GMAIL_DOMAINS.has(domain)) return normalized;

	return `${localPart.replace(/\./g, "")}@gmail.com`;
}

/** Match all Gmail dot spellings of a verified address in the local user store. */
export function emailIdentityPattern(value: string): RegExp {
	const normalized = value.trim().toLowerCase();
	const key = emailIdentityKey(normalized);
	const [localPart = "", domain = ""] = key.split("@");
	if (domain !== "gmail.com") {
		return new RegExp(`^${escapeRegex(normalized)}$`, "i");
	}

	const localPattern = Array.from(localPart, escapeRegex).join("\\.?");
	return new RegExp(`^${localPattern}@(gmail\\.com|googlemail\\.com)$`, "i");
}

export function gmailIdentityLocalPart(value: string): string | null {
	const key = emailIdentityKey(value);
	const [localPart = "", domain = ""] = key.split("@");
	return domain === "gmail.com" ? localPart : null;
}
