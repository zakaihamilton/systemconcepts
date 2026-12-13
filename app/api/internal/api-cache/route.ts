import { writeApiCache } from "@util/api/apiCache";
import {
	handleInternalPost,
	internalJsonResponse,
} from "@util/api/internalPost";
import { logger as structuredLogger } from "@util/api/logger";
import { internalCacheRequestSchema } from "@util/api/schemas";

export const dynamic = "force-dynamic";

export function POST(request: any) {
	return handleInternalPost({
		request,
		schema: internalCacheRequestSchema,
		handleBody: async ({ type, key, body }) => writeApiCache(type, key, body),
		handleError: (error) => {
			structuredLogger.error("[API Cache Write] Unexpected error:", error);
			return internalJsonResponse({ ok: false });
		},
	});
}
