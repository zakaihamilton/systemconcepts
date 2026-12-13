import { fetchJSON } from "@util/api/fetch";
import DeleteItemMenu from "@views/shared/DeleteItemMenu";
export default function ItemMenuWidget({ item, store }: any) {
	return (
		<DeleteItemMenu
			item={item}
			store={store}
			onDone={async (selection: any[]) => {
				const records = selection.map((selected) => ({ id: selected.id }));
				await fetchJSON("/api/users", {
					body: JSON.stringify(records),
					method: "DELETE",
				});
			}}
		/>
	);
}
