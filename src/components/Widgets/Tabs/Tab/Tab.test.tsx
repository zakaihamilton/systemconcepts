import { render } from "@testing-library/react";
import { Tabs } from "@ui/Tabs";
import { useDeviceType } from "@util/browser/styles";
import TabWidget from "./Tab";

jest.mock("@util/browser/styles");

function renderTab(deviceType: string) {
	asMock(useDeviceType).mockReturnValue(deviceType);
	const { getByText } = render(
		<Tabs value="tab">
			<TabWidget
				icon={<span data-testid="icon" />}
				label="My Tab"
				value="tab"
			/>
		</Tabs>,
	);
	return getByText("My Tab");
}

describe("TabWidget Component", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("renders content with desktop styling when not on phone", () => {
		const labelEl = renderTab("desktop");
		expect(labelEl).toBeInTheDocument();
		expect(labelEl).not.toHaveClass("mobile");
	});

	it("renders content with mobile styling when on phone", () => {
		const labelEl = renderTab("phone");
		expect(labelEl).toBeInTheDocument();
		expect(labelEl).toHaveClass("mobile");
	});
});
