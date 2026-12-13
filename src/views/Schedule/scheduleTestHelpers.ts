export function createStore(initial: Record<string, any> = {}) {
	const state: Record<string, any> = { lastViewMode: null, ...initial };
	return {
		useState: jest.fn(() => ({ ...state })),
		update: jest.fn((fn) => fn(state)),
		_state: state,
	};
}

export function createToolbarHelpers(useToolbar: any) {
	const getToolbarItem = (id: any) =>
		asMock(useToolbar)
			.mock.calls.at(-1)?.[0]
			?.items?.find((item: any) => item.id === id);
	return {
		getToolbarItem,
		getWidgetState: (id: any) => getToolbarItem(id).element.props.state,
		getWidgetItems: (id: any) => getToolbarItem(id).element.props.items,
	};
}
