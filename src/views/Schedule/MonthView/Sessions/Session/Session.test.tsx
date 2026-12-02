import { render, screen } from "@testing-library/react";
import { useSessionTextColor } from "@util/data/colors";
import { toPath } from "@util/domain/views";
import Session from "./Session";

jest.mock("@util/data/colors", () => ({
	useSessionTextColor: jest.fn(() => "#000"),
}));
jest.mock("@util/domain/views", () => ({
	toPath: jest.fn((p) => p),
}));
jest.mock("@ui/Link", () => ({ children, onClick, href }: any) => (
	<a href={href} onClick={onClick}>
		{children}
	</a>
));
jest.mock("@widgets/SessionIcon", () => () => <span data-testid="icon" />);

describe("MonthView Sessions Session", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		asMock(useSessionTextColor).mockReturnValue("#222");
		asMock(toPath).mockImplementation((p: any) => p);
	});

	it("renders the name, group, and a session link", () => {
		render(
			<Session
				group="alpha"
				year="2024"
				date="2024-06-01"
				name="Meet"
				color="#0f0"
				type="video"
				isPlaying
			/>,
		);
		expect(screen.getByText("Meet")).toBeInTheDocument();
		expect(screen.getByText("Alpha")).toBeInTheDocument();
		expect(screen.getByText("Meet").closest("a")).toHaveAttribute(
			"href",
			expect.stringContaining("session?group=alpha"),
		);
	});
});
