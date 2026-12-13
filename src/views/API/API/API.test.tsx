import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { fetchJSON } from "@util/api/fetch";
import { useTranslations } from "@util/domain/translations";
import Cookies from "js-cookie";
import API from "./index";

jest.mock("@util/domain/translations");
jest.mock("@util/api/fetch");
jest.mock("js-cookie");
jest.mock("@components/PageLoad", () => {
	return function MockPageLoad() {
		return <div data-testid="page-load">Loading...</div>;
	};
});

function mockSignedInCookies(id = "testuser") {
	asMock(Cookies.get).mockImplementation((key: any) => {
		if (key === "id") return id;
		if (key === "hash") return "testhash";
		return null;
	});
}

function mockSignedInUser(
	user: { id: string; rssToken?: string; role?: string; err?: string } = {
		id: "testuser",
		rssToken: "token123",
		role: "user",
	},
) {
	mockSignedInCookies(user.id);
	asMock(fetchJSON).mockResolvedValue(user);
}

function mockClipboardWriteText() {
	const writeText = jest.fn();
	Object.assign(navigator, { clipboard: { writeText } });
	return writeText;
}

async function renderAndClickCopyCode() {
	const view = render(<API />);
	await waitFor(() => {
		expect(view.getByText("Copy Code")).toBeInTheDocument();
	});
	fireEvent.click(view.getByText("Copy Code"));
	return view;
}

function setupPinnedSectionNavigation(
	getBounds: (element: HTMLElement) => DOMRect,
) {
	const scrollParent = {
		addEventListener: jest.fn(),
		removeEventListener: jest.fn(),
	};
	const querySelector = jest
		.spyOn(document, "querySelector")
		.mockReturnValue(scrollParent as unknown as Element);
	const originalGetBoundingClientRect =
		HTMLElement.prototype.getBoundingClientRect;
	HTMLElement.prototype.getBoundingClientRect = jest.fn(function () {
		return getBounds(this);
	});
	global.ResizeObserver = jest.fn().mockImplementation(() => ({
		observe: jest.fn(),
		disconnect: jest.fn(),
	}));
	return () => {
		HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
		querySelector.mockRestore();
	};
}

describe("API View", () => {
	const mockTranslations = {
		API: "API",
		API_FEED: "JSON API Feed",
		API_FEED_DESCRIPTION: "Retrieve all sessions in JSON format.",
		API_DOCUMENTATION: "API Documentation & Examples",
		COPY_URL: "Copy URL",
		ACCESS_DENIED: "Acess Denied",
	};

	beforeEach(() => {
		jest.clearAllMocks();
		asMock(useTranslations).mockReturnValue(mockTranslations);
		asMock(Cookies.get).mockReturnValue(null);
	});

	it("renders nothing if not signed in", () => {
		const { container } = render(<API />);
		expect(container.firstChild).toBeNull();
	});

	it("renders loading indicator while fetching user data", () => {
		asMock(fetchJSON).mockReturnValue(new Promise(() => {})); // Never resolves
		mockSignedInCookies();

		const { getByTestId } = render(<API />);
		expect(getByTestId("page-load")).toBeInTheDocument();
	});

	it("renders access denied state for visitor role", async () => {
		mockSignedInUser({ id: "visitoruser", role: "visitor" });

		const { getByText } = render(<API />);
		await waitFor(() => {
			expect(getByText("Acess Denied")).toBeInTheDocument();
		});
	});

	it("renders API documentation when signed in and user has rssToken", async () => {
		mockSignedInUser();

		const { getByText } = render(<API />);

		await waitFor(() => {
			expect(getByText("API")).toBeInTheDocument();
			expect(getByText("Sessions API")).toBeInTheDocument();
			expect(
				getByText("http://localhost/api/sessions?id=testuser&token=token123"),
			).toBeInTheDocument();
		});
	});

	it("copies API URL to clipboard when Copy URL is clicked", async () => {
		mockSignedInUser();

		const mockWriteText = mockClipboardWriteText();

		const { getByText } = render(<API />);

		await waitFor(() => {
			fireEvent.click(getByText("Copy URL"));
			expect(mockWriteText).toHaveBeenCalledWith(
				"http://localhost/api/sessions?id=testuser&token=token123",
			);
		});
	});

	it("switches tabs when tab buttons are clicked", async () => {
		mockSignedInUser();

		const { getByText } = render(<API />);

		await waitFor(() => {
			expect(getByText("cURL")).toBeInTheDocument();
		});

		// Switch to JavaScript Tab
		fireEvent.click(getByText("JavaScript (Fetch)"));
		await waitFor(() => {
			expect(
				getByText(/fetch\("http:\/\/localhost\/api\/sessions/),
			).toBeInTheDocument();
		});

		// Switch to Python Tab
		fireEvent.click(getByText("Python"));
		await waitFor(() => {
			expect(getByText(/requests\.get\(url/)).toBeInTheDocument();
		});
	});

	it("jumps to sessions API sections without changing the route hash", async () => {
		mockSignedInUser();

		const scrollIntoView = jest.fn();
		window.location.hash = "#api";
		HTMLElement.prototype.scrollIntoView = scrollIntoView;
		const { getByRole } = render(<API />);

		await waitFor(() => {
			expect(getByRole("button", { name: "Endpoint" })).toBeInTheDocument();
		});

		fireEvent.click(getByRole("button", { name: "Query Parameters" }));

		expect(scrollIntoView).toHaveBeenCalledWith({
			behavior: "smooth",
			block: "start",
		});
		expect(getByRole("button", { name: "Query Parameters" })).toHaveAttribute(
			"aria-current",
			"true",
		);
		expect(window.location.hash).toBe("#api");
	});

	it("denies access when rssToken is missing", async () => {
		mockSignedInCookies();
		asMock(fetchJSON).mockResolvedValue({
			id: "testuser",
			role: "user",
		});

		const { getByText } = render(<API />);
		await waitFor(() => {
			expect(getByText("Acess Denied")).toBeInTheDocument();
		});
	});

	it("keeps loading when user fetch fails", async () => {
		mockSignedInCookies();
		asMock(fetchJSON).mockRejectedValue(new Error("network"));

		const { getByTestId } = render(<API />);
		expect(getByTestId("page-load")).toBeInTheDocument();
		await waitFor(() => {
			expect(fetchJSON).toHaveBeenCalled();
		});
		expect(getByTestId("page-load")).toBeInTheDocument();
	});

	it("allows admin role access", async () => {
		mockSignedInUser({ id: "admin", rssToken: "tok", role: "admin" });

		const { getByText } = render(<API />);
		await waitFor(() => {
			expect(getByText("Sessions API")).toBeInTheDocument();
		});
	});

	it("denies access when user fetch returns err", async () => {
		mockSignedInCookies();
		asMock(fetchJSON).mockResolvedValue({ err: "not found" });

		const { getByText } = render(<API />);
		await waitFor(() => {
			expect(getByText("Acess Denied")).toBeInTheDocument();
		});
	});

	it("renders query parameters table and JSON schema sections", async () => {
		mockSignedInUser();

		const { getAllByText, getByText } = render(<API />);
		await waitFor(() => {
			expect(getAllByText("Query Parameters").length).toBeGreaterThan(0);
			expect(getByText("group")).toBeInTheDocument();
			expect(getByText("tag")).toBeInTheDocument();
			expect(getAllByText("JSON Response Schema").length).toBeGreaterThan(0);
			expect(getByText(/SessionsResponse/)).toBeInTheDocument();
		});
	});

	it("copies code example when Copy Code is clicked", async () => {
		mockSignedInUser();

		const mockWriteText = mockClipboardWriteText();
		await renderAndClickCopyCode();
		expect(mockWriteText).toHaveBeenCalledWith(
			expect.stringContaining('curl -X GET "http://localhost/api/sessions'),
		);
	});

	it("shows copied feedback after copying URL then resets", async () => {
		jest.useFakeTimers();
		mockSignedInUser();
		asMock(useTranslations).mockReturnValue({
			...mockTranslations,
			API_COPIED: "Copied!",
			API_COPY_CODE: "Copy Code",
			API_COPIED_CODE: "Copied Code!",
		});

		mockClipboardWriteText();

		const { getByText } = render(<API />);
		await waitFor(() => {
			expect(getByText("Copy URL")).toBeInTheDocument();
		});

		fireEvent.click(getByText("Copy URL"));
		expect(getByText("Copied!")).toBeInTheDocument();

		act(() => {
			jest.advanceTimersByTime(2000);
		});
		expect(getByText("Copy URL")).toBeInTheDocument();
		jest.useRealTimers();
	});

	it("pins section nav on scroll and updates active section", async () => {
		mockSignedInUser();

		const restoreSectionNavigation = setupPinnedSectionNavigation((element) => {
			if (element.id === "api-sessions-parameters") {
				return {
					x: 0,
					y: 90,
					top: 90,
					bottom: 200,
					left: 0,
					right: 400,
					width: 400,
					height: 40,
					toJSON: () => ({}),
				};
			}
			if (element.id === "api-sessions-endpoint") {
				return {
					x: 0,
					y: 200,
					top: 200,
					bottom: 300,
					left: 0,
					right: 400,
					width: 400,
					height: 40,
					toJSON: () => ({}),
				};
			}
			return {
				x: 10,
				y: 0,
				top: 0,
				bottom: 50,
				left: 10,
				right: 310,
				width: 300,
				height: 40,
				toJSON: () => ({}),
			};
		});

		const { getByRole } = render(<API />);
		await waitFor(() => {
			expect(getByRole("button", { name: "Endpoint" })).toBeInTheDocument();
		});

		fireEvent.scroll(window);
		await waitFor(() => {
			expect(getByRole("button", { name: "Query Parameters" })).toHaveAttribute(
				"aria-current",
				"true",
			);
		});

		fireEvent(window, new Event("transitionrun", { bubbles: true }));
		fireEvent(window, new Event("transitionstart", { bubbles: true }));
		fireEvent(window, new Event("resize"));

		restoreSectionNavigation();
	});

	it("renders fixed section nav in a portal when pinned", async () => {
		mockSignedInUser();

		const restoreSectionNavigation = setupPinnedSectionNavigation(() => {
			return {
				x: 12,
				y: 0,
				top: 0,
				bottom: 48,
				left: 12,
				right: 332,
				width: 320,
				height: 48,
				toJSON: () => ({}),
			};
		});

		render(<API />);
		await waitFor(() => {
			expect(
				screen.getByRole("button", { name: "Endpoint" }),
			).toBeInTheDocument();
		});

		fireEvent.scroll(window);
		await waitFor(() => {
			expect(
				document.body.querySelector('[class*="sectionNavFixed"]'),
			).toBeTruthy();
		});

		restoreSectionNavigation();
	});

	it("shows copied feedback after copying code", async () => {
		jest.useFakeTimers();
		mockSignedInUser();
		asMock(useTranslations).mockReturnValue({
			...mockTranslations,
			API_COPY_CODE: "Copy Code",
			API_COPIED_CODE: "Copied Code!",
		});

		mockClipboardWriteText();

		const { getByText } = await renderAndClickCopyCode();
		expect(getByText("Copied Code!")).toBeInTheDocument();

		act(() => {
			jest.advanceTimersByTime(2000);
		});
		expect(getByText("Copy Code")).toBeInTheDocument();
		jest.useRealTimers();
	});
});
