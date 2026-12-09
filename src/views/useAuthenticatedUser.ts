import { fetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";
import Cookies from "js-cookie";
import { useEffect, useState } from "react";

export function useAuthenticatedUser() {
	const [user, setUser] = useState<any>(null);
	const userId = Cookies.get("id");
	const isSignedIn = userId && Cookies.get("hash");

	useEffect(() => {
		if (isSignedIn) {
			fetchJSON("/api/users", {
				headers: {
					id: userId,
				},
			})
				.then((data) => {
					setUser(data);
				})
				.catch(structuredLogger.error);
		}
	}, [isSignedIn, userId]);

	return { user, userId, isSignedIn };
}
