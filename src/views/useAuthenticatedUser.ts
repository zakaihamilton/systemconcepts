import PageLoad from "@components/PageLoad";
import { fetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";
import Cookies from "js-cookie";
import type { ReactNode } from "react";
import { createElement, useEffect, useState } from "react";

export function getAuthenticatedUserFallback(
	isSignedIn: any,
	user: any,
	accessDenied: () => ReactNode,
) {
	if (!isSignedIn) return null;
	if (!user) return createElement(PageLoad);
	if (user.err || user.role === "visitor" || !user.rssToken) {
		return accessDenied();
	}
	return undefined;
}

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
