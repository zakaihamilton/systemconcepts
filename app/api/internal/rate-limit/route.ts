import {
	handleInternalPost,
	internalJsonResponse,
} from "@util/api/internalPost";
import { logger as structuredLogger } from "@util/api/logger";
import { internalRateLimitRequestSchema } from "@util/api/schemas";
import { checkRateLimit } from "@util/auth/rateLimit";

export const dynamic = "force-dynamic";

export function POST(request: any) {
	return handleInternalPost({
		request,
		schema: internalRateLimitRequestSchema,
		handleBody: async ({ ip, limit = 60, windowMs = 60 * 1000 }) => {
			await checkRateLimit({ ip }, { limit, windowMs, key: String(ip) });
		},
		handleError: (error) => {
			if (error === "RATE_LIMIT_EXCEEDED")
				return internalJsonResponse({ ok: false });
			structuredLogger.error("[Rate Limit Internal] Unexpected error:", error);
			return internalJsonResponse({ ok: false }, 503);
		},
	});
}
