import ItemMenu from "@components/ItemMenu";
import DeleteIcon from "@icons/svg/Delete.svg";
import { useTranslations } from "@util/domain/translations";
import { createDeleteMenuItem } from "./createDeleteMenuItem";

export default function DeleteItemMenu({ item, store, onDone }: any) {
	const translations = useTranslations();
	const menuItems = [
		createDeleteMenuItem({
			item,
			store,
			name: translations.DELETE,
			icon: <DeleteIcon />,
			onDone,
		}),
	];

	return <ItemMenu item={item} menuItems={menuItems} store={store} />;
}
