import type { ReactNode } from "react";

type DeleteMenuItemOptions = {
	item: any;
	store: { update: (callback: (state: any) => void) => void };
	name: string;
	icon: ReactNode;
	onDone: (selection: any[]) => Promise<void>;
};

export function createDeleteMenuItem({
	item,
	store,
	name,
	icon,
	onDone,
}: DeleteMenuItemOptions) {
	return {
		id: "delete",
		name,
		icon,
		onClick: () => {
			store.update((state) => {
				state.select = [item];
				state.mode = "delete";
				state.severity = "error";
				state.onDone = onDone;
			});
		},
	};
}
