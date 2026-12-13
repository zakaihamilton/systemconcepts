import MenuIcon from "@icons/svg/Menu.svg";
import IconButton from "@ui/IconButton";
import { useDeviceType } from "@util/browser/styles";
import { useTranslations } from "@util/domain/translations";
import Tooltip from "@widgets/Tooltip";
import { MainStore } from "../Main";

export default function MenuToggleIcon({ label }: { label: string }) {
	const translations = useTranslations();
	const isMobile = useDeviceType() !== "desktop";
	const title = translations[label];

	return (
		<Tooltip arrow title={title}>
			<IconButton
				aria-label={title}
				onClick={() =>
					MainStore.update((state) => {
						if (isMobile) {
							state.showSlider = true;
						} else {
							state.showSideBar = !state.showSideBar;
						}
					})
				}
				size="large"
			>
				<MenuIcon />
			</IconButton>
		</Tooltip>
	);
}
