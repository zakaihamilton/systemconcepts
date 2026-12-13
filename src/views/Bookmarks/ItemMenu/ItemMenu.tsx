import { BookmarksStore as Bookmarks } from "@components/Bookmarks";
import DeleteItemMenu from "@views/shared/DeleteItemMenu";
export default function ItemMenuWidget({ item, store }: any) {
	return (
		<DeleteItemMenu
			item={item}
			store={store}
			onDone={async (selection: any[]) => {
				Bookmarks.update((s) => {
					s.bookmarks = s.bookmarks.filter(
						(bookmark) =>
							!selection.find((selected) => selected.id === bookmark.id),
					);
				});
			}}
		/>
	);
}
