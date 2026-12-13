import AddIcon from "@icons/svg/Add.svg";
import CreateNewFolderIcon from "@icons/svg/CreateNewFolder.svg";
import FolderIcon from "@icons/svg/Folder.svg";
import InsertDriveFileIcon from "@icons/svg/InsertDriveFile.svg";
import { makePath } from "@util/data/path";
import { useTranslations } from "@util/domain/translations";
import { importData } from "@util/storage/importExport";
import storage from "@util/storage/storage";
import SpeedDial from "@widgets/SpeedDial";
import { StorageStore } from "../Store";

function showStorageError(error: any) {
	StorageStore.update((state) => {
		state.message = error;
		state.severity = "error";
	});
}

async function createStorageItem(
	name: string,
	path: string,
	alreadyExistsMessage: string,
	create: (target: string) => Promise<void>,
) {
	if (!name) return;
	const target = makePath(path, name);
	try {
		if (await storage.exists(target)) throw alreadyExistsMessage;
		await create(target);
	} catch (error) {
		showStorageError(error);
	}
}

async function importStorageItem(
	path: string,
	importer: (body: string, name: string) => Promise<void>,
	withName: boolean,
) {
	let body = "";
	let name = "";
	try {
		const imported = await importData();
		body = imported.body;
		if (withName) name = imported.name;
	} catch (error) {
		if (error) showStorageError(error);
	}
	try {
		await importer(body, name);
		StorageStore.update((state) => {
			state.counter++;
		});
	} catch (error) {
		showStorageError(error);
	}
}

export function useActions(data: any) {
	const { mode, type } = StorageStore.useState();
	if (mode === "create") {
		data = [
			{
				id: type,
				name: "",
				create: true,
			},
			...data,
		];
	}
	return data;
}

export default function Actions({ data, path, readOnly }: any) {
	const { mode } = StorageStore.useState();
	const translations = useTranslations();

	const addItems: any[] = [
		{
			id: "file",
			name: translations.NEW_FILE,
			icon: <InsertDriveFileIcon />,
			tooltip: translations.FILE,
			placeholder: translations.FILE_NAME_PLACEHOLDER,
			onDone: (name: string) =>
				createStorageItem(
					name,
					path,
					translations.ALREADY_EXISTS.replace("${name}", name),
					(target) => storage.writeFile(target, ""),
				),
		},
		{
			id: "folder",
			name: translations.NEW_FOLDER,
			icon: <CreateNewFolderIcon />,
			tooltip: translations.FOLDER,
			placeholder: translations.FOLDER_NAME_PLACEHOLDER,
			onDone: (name: string) =>
				createStorageItem(
					name,
					path,
					translations.ALREADY_EXISTS.replace("${name}", name),
					(target) => storage.createFolder(target),
				),
		},
	]
		.filter(Boolean)
		.map((item: any) => {
			return {
				onClick: () => {
					StorageStore.update((s) => {
						s.type = item.id;
						s.name = "";
						s.icon = item.icon;
						s.tooltip = item.tooltip;
						s.placeholder = item.placeholder;
						s.mode = "create";
						s.onDone = item.onDone;
						s.onValidate = item.onValidate;
					});
				},
				...item,
			};
		});

	addItems.push(
		...[
			{
				id: "importFile",
				name: translations.IMPORT_FILE,
				icon: <InsertDriveFileIcon />,
				tooltip: translations.FILE,
				onClick: () =>
					importStorageItem(
						path,
						(body, name) => storage.writeFile(`${path}/${name}`, body),
						true,
					),
			},
			{
				id: "importFolder",
				name: translations.IMPORT_FOLDER,
				icon: <FolderIcon />,
				tooltip: translations.FOLDER,
				onClick: () =>
					importStorageItem(
						path,
						(body) => storage.importFolder(path, JSON.parse(body)),
						false,
					),
			},
		],
	);

	return (
		<SpeedDial
			visible={!mode && path && data && !readOnly}
			items={addItems}
			icon={<AddIcon />}
		/>
	);
}
