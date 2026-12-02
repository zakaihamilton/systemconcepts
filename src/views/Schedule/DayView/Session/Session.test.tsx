import { render, screen } from "@testing-library/react";
import Session from "./Session";

jest.mock("@util/data/colors", () => ({
	useSessionTextColor: jest.fn(() => "#222"),
}));

jest.mock("@util/domain/views", () => ({
	toPath: jest.fn((path) => path),
}));

jest.mock("@widgets/SessionIcon", () => ({
	__esModule: true,
	default: ({ type }: any) => <span data-testid="icon">{type}</span>,
}));

jest.mock("@ui/Link", () => ({
	__esModule: true,
	default: ({ children, href, onClick, className, style }: any) => (
		<a href={href} onClick={onClick} className={className} style={style}>
			{children}
		</a>
	),
}));


describe("DayView Session", () => {
	it("renders name, type icon, and a session link", () => {
		render(
			<Session
				group="ai"
				year="2024"
				date="2024-01-01"
				name="Talk"
				color="#abc"
				type="video"
			/>,
		);

		expect(screen.getByText("Talk")).toBeInTheDocument();
		expect(screen.getByTestId("icon")).toHaveTextContent("video");
		expect(screen.getByText("Talk").closest("a")).toHaveAttribute(
			"href",
			expect.stringContaining("session?group=ai"),
		);
	});

	it("applies playing styles when isPlaying is true", () => {
		const { container } = render(
			<Session
				group="ai"
				year="2024"
				date="2024-01-01"
				name="Talk"
				color="#abc"
				type="audio"
				isPlaying
			/>,
		);
		expect(container.querySelector("a").className).toMatch(/playing/);
	});
});
