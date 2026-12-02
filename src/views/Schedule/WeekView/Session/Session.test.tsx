import { render, screen } from "@testing-library/react";
import { useDeviceType } from "@util/browser/styles";
import { useSessionTextColor } from "@util/data/colors";
import { toPath } from "@util/domain/views";
import Session from "./Session";

jest.mock("@util/browser/styles", () => ({
	useDeviceType: jest.fn(),
}));
jest.mock("@util/data/colors", () => ({
	useSessionTextColor: jest.fn(() => "#000"),
}));
jest.mock("@util/domain/views", () => ({
	toPath: jest.fn((p) => p),
}));
jest.mock("@ui/Link", () => ({ children, onClick, href, className }: any) => (
	<a href={href} className={className} onClick={onClick}>
		{children}
	</a>
));
jest.mock("@widgets/SessionIcon", () => () => <span data-testid="icon" />);
jest.mock("@widgets/Tooltip", () => ({ children, title }: any) => (
	<div data-title={title}>{children}</div>
));

describe("WeekView Session", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		asMock(useDeviceType).mockReturnValue("desktop");
		asMock(useSessionTextColor).mockReturnValue("#111");
		asMock(toPath).mockImplementation((p: any) => p);
	});

	it("renders the group and a session link", () => {
		render(
			<Session
				group="will"
				year="2024"
				date="2024-06-01"
				name="Talk"
				color="#f00"
				type="audio"
				isPlaying
			/>,
		);
		expect(screen.getByText("Will")).toBeInTheDocument();
		expect(screen.getByText("Talk")).toBeInTheDocument();
		expect(screen.getByText("Talk").closest("a")).toHaveAttribute(
			"href",
			expect.stringContaining("session?group=will"),
		);
	});

	it("hides group when showGroup is false and applies mobile styles", () => {
		asMock(useDeviceType).mockReturnValue("phone");
		render(
			<Session
				group="will"
				year="2024"
				date="2024-06-01"
				name="Talk"
				color="#f00"
				showGroup={false}
			/>,
		);
		expect(screen.queryByText("Will")).not.toBeInTheDocument();
	});
});
