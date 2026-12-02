import roles from "@data/roles";
import AccountCircleIcon from "@icons/svg/AccountCircle.svg";
import EmailIcon from "@icons/svg/Email.svg";
import RecentActorsIcon from "@icons/svg/RecentActors.svg";
import TodayIcon from "@icons/svg/Today.svg";
import { fetchJSON, useFetchJSON } from "@util/api/fetch";
import { logger as structuredLogger } from "@util/api/logger";
import { createStore, useLocalStorage } from "@util/browser/store";
import { useDeviceType } from "@util/browser/styles";
import { isRTL } from "@util/data/string";
import { useTranslations } from "@util/domain/translations";
import { addPath, toPath } from "@util/domain/views";
import Row from "@widgets/Row";
import StatusBar from "@widgets/StatusBar";
import Table from "@widgets/Table";
import { useCallback, useEffect, useState } from "react";
import ItemMenu from "../ItemMenu";
import PerministerRoster from "../PerministerRoster/PerministerRoster";
import styles from "./Users.module.css";
export const UsersStoreDefaults = {
	mode: "",
	name: "",
	select: null,
	counter: 1,
	onDone: null,
	order: "desc",
	offset: 0,
	orderBy: "",
	roleFilter: "",
};

export const UsersStore = createStore(UsersStoreDefaults);

function LocalUsers() {
	const isPhone = useDeviceType() === "phone";
	const translations = useTranslations();
	const {
		roleFilter,
		viewMode = "table",
		mode,
		select,
		counter,
	} = UsersStore.useState();
	useLocalStorage("UsersStore", UsersStore, ["viewMode"]);
	const [data, , loading] = useFetchJSON("/api/users", {}, [counter]);
	const [inProgress, setProgress] = useState(false);

	useEffect(() => {
		UsersStore.update((s) => {
			Object.assign(s, UsersStoreDefaults);
		});
	}, []);

	const userClick = useCallback(
		(item: any) => {
			const { id, firstName, lastName } = item;
			if (select) {
				const exists = select.find((item: any) => item.id === id);
				UsersStore.update((s) => {
					if (exists) {
						s.select = select.filter((item: any) => item.id !== id);
					} else {
						s.select = [...select, item];
					}
				});
				return;
			}
			addPath("user/" + id + "?name=" + firstName + " " + lastName);
		},
		[select],
	);

	const columns = [
		{
			id: "nameWidget",
			title: translations.NAME,
			sortable: "name",
		},
		!isPhone && {
			id: "id",
			title: translations.ID,
			sortable: true,
			icon: <AccountCircleIcon />,
		},
		!isPhone && {
			id: "email",
			title: translations.EMAIL_ADDRESS,
			sortable: true,
			icon: <EmailIcon />,
		},
		!isPhone && {
			id: "date",
			title: translations.DATE,
			sortable: "utc",
			icon: <TodayIcon />,
		},
		{
			id: "roleWidget",
			title: translations.ROLE,
			sortable: "role",
			icon: <RecentActorsIcon />,
			selected: () => roleFilter,
			onSelectable: (item: any) => item.role,
			onClick: (item: any) =>
				UsersStore.update((s) => {
					if (s.roleFilter) {
						s.roleFilter = "";
					} else {
						s.roleFilter = typeof item.role !== "undefined" && item.role;
					}
					s.offset = 0;
				}),
		},
	];

	const mapper = (item: any) => {
		let { id, firstName, lastName } = item;
		const name = [firstName, lastName].filter(Boolean).join(" ");
		const iconWidget = <ItemMenu item={item} store={UsersStore} />;
		const roleItem = roles.find((role) => role.id === item.role);
		const rtl = isRTL(name);
		const labelName = rtl ? (
			<div className={styles.name}>
				<span>{lastName}</span>
				<b>{firstName}</b>
			</div>
		) : (
			<div className={styles.name}>
				<b>{firstName}</b>
				<span>{lastName}</span>
			</div>
		);
		const href =
			"#users/" + toPath("user/" + id + "?name=" + firstName + " " + lastName);
		return {
			...item,
			nameWidget: (
				<Row
					href={href}
					onClick={userClick.bind(null, item)}
					icons={iconWidget}
				>
					{labelName}
				</Row>
			),
			roleWidget: roleItem && translations[roleItem.name],
			name,
			date: new Date(item.utc).toLocaleDateString("en-GB"),
		};
	};

	const filter = (item: any) => {
		const { role } = item;
		const show = !roleFilter || roleFilter === role;
		return show;
	};

	const statusBar = (
		<StatusBar data={data} mapper={mapper} store={UsersStore} />
	);

	const onImport = (data: any) => {
		const body = JSON.stringify(data);
		setProgress(true);
		fetchJSON("/api/users", {
			method: "PUT",
			body,
		})
			.then(({ err }: any) => {
				if (err) {
					structuredLogger.error(err);
					throw err;
				}
				setProgress(false);
				UsersStore.update((s) => {
					s.counter++;
				});
			})
			.catch((err) => {
				structuredLogger.error(err);
				setProgress(false);
			});
	};

	return (
		<Table
			name="users"
			store={UsersStore}
			onImport={onImport}
			columns={columns}
			data={data}
			refresh={() => {
				UsersStore.update((s) => {
					s.counter++;
				});
			}}
			viewModes={{
				list: {
					className: isPhone ? styles.listPhoneItem : styles.listItem,
				},
				table: null,
			}}
			mapper={mapper}
			filter={filter}
			statusBar={statusBar}
			loading={loading || inProgress}
			depends={[mode, select, translations, viewMode, roleFilter]}
		/>
	);
}

export default function Users() {
	if (process.env.NEXT_PUBLIC_PERMINISTER_LOGIN_ENABLED === "true") {
		return <PerministerRoster />;
	}
	return <LocalUsers />;
}
