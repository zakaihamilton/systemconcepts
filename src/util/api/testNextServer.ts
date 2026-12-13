export function createTestNextServer({
	setGlobalResponse = false,
	jsonContentType = false,
	redirect = false,
}: {
	setGlobalResponse?: boolean;
	jsonContentType?: boolean;
	redirect?: boolean;
} = {}) {
	class TestHeaders {
		values: Map<string, string>;

		constructor(values: HeadersInit = {}) {
			this.values = new Map(
				Object.entries(values).map(([key, value]) => [
					key.toLowerCase(),
					String(value),
				]),
			);
		}

		get(name: string) {
			return this.values.get(name.toLowerCase()) ?? null;
		}

		set(name: string, value: string) {
			this.values.set(name.toLowerCase(), String(value));
		}
	}

	class TestResponse {
		body: any;
		status: number;
		headers: TestHeaders;

		constructor(body: any, init: ResponseInit = {}) {
			this.body = body;
			this.status = init.status || 200;
			this.headers = new TestHeaders(init.headers);
		}

		async json() {
			return JSON.parse(this.body);
		}

		static json(body: any, init: ResponseInit = {}) {
			return new TestResponse(JSON.stringify(body), {
				...init,
				headers: {
					...(jsonContentType ? { "Content-Type": "application/json" } : {}),
					...init.headers,
				},
			});
		}

		static redirect(url: string | URL, init: ResponseInit = {}) {
			return new TestResponse(null, {
				...init,
				headers: { ...init.headers, Location: url.toString() },
			});
		}
	}

	if (setGlobalResponse) {
		global.Response = TestResponse as unknown as typeof Response;
	}
	return { NextResponse: TestResponse };
}

export function createRssTestNextServer() {
	return createTestNextServer({ setGlobalResponse: true });
}

export function createSessionsTestNextServer() {
	return createTestNextServer({
		setGlobalResponse: true,
		jsonContentType: true,
	});
}
