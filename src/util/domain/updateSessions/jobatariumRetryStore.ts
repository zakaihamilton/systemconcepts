import Cookies from "js-cookie";

type RetryItem = {
	sourceKey: string;
	sessionId: string;
	queued?: boolean;
	error?: string;
};

export function createJobatariumRetryStore<T extends RetryItem>(
	storagePrefix: string,
	updatedEvent: string,
) {
	function storageKey() {
		const userId = String(Cookies.get("id") || "")
			.trim()
			.toLowerCase();
		return userId ? `${storagePrefix}:${userId}` : null;
	}

	function read(): T[] {
		if (typeof window === "undefined") return [];
		const key = storageKey();
		if (!key) return [];
		try {
			const value = JSON.parse(localStorage.getItem(key) || "[]");
			return Array.isArray(value)
				? value.filter(
						(item) =>
							item &&
							typeof item.sourceKey === "string" &&
							typeof item.sessionId === "string" &&
							typeof item.error === "string",
					)
				: [];
		} catch {
			return [];
		}
	}

	function write(items: T[]) {
		if (typeof window === "undefined") return;
		const key = storageKey();
		if (!key) return;
		try {
			if (items.length) localStorage.setItem(key, JSON.stringify(items));
			else localStorage.removeItem(key);
			window.dispatchEvent(new Event(updatedEvent));
		} catch {
			// Keep the current session usable if browser storage is unavailable.
		}
	}

	function subscribe(listener: () => void) {
		if (typeof window === "undefined") return () => {};
		window.addEventListener(updatedEvent, listener);
		return () => window.removeEventListener(updatedEvent, listener);
	}

	return { read, write, subscribe };
}

export function rememberFailedJobatariumRetries<T extends RetryItem>(
	store: ReturnType<typeof createJobatariumRetryStore<T>>,
	results: T[],
) {
	const failures = results.filter((result) => !result.queued);
	if (failures.length === 0) return;
	const retries = new Map(store.read().map((item) => [item.sourceKey, item]));
	for (const failure of failures) retries.set(failure.sourceKey, failure);
	store.write([...retries.values()]);
}

export function forgetJobatariumRetries<T extends RetryItem>(
	store: ReturnType<typeof createJobatariumRetryStore<T>>,
	sourceKeys: string[],
) {
	const keys = new Set(sourceKeys);
	store.write(store.read().filter((item) => !keys.has(item.sourceKey)));
}
