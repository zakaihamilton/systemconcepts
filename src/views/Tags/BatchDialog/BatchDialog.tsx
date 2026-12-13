import EditAttributesIcon from "@icons/svg/EditAttributes.svg";
import ExpandLess from "@icons/svg/ExpandLess.svg";
import ExpandMore from "@icons/svg/ExpandMore.svg";
import { LIBRARY_LOCAL_PATH } from "@sync/constants";
import { bumpLibraryCounter } from "@sync/libraryCounter";
import Box from "@ui/Box";
import Button from "@ui/Button";
import CircularProgress from "@ui/CircularProgress";
import Collapse from "@ui/Collapse";
import Dialog from "@ui/Dialog";
import DialogActions from "@ui/DialogActions";
import DialogContent from "@ui/DialogContent";
import DialogTitle from "@ui/DialogTitle";
import Divider from "@ui/Divider";
import IconButton from "@ui/IconButton";
import List from "@ui/List";
import ListItem from "@ui/ListItem";
import ListItemText from "@ui/ListItemText";
import MenuItem from "@ui/MenuItem";
import TextField from "@ui/TextField";
import Typography from "@ui/Typography";
import { logger as structuredLogger } from "@util/api/logger";
import { makePath } from "@util/data/path";
import { useTranslations } from "@util/domain/translations";
import storage from "@util/storage/storage";
import { LibraryTagKeys } from "@views/Library/Icons";
import React, { useEffect, useMemo, useState } from "react";
import dialog from "../../../css/dialog-patterns.module.css";
import { createBatchTagUpdater, updateFileItems } from "../updateFileItems";
import styles from "./BatchDialog.module.css";

function TagKeySelect({ label, value, onChange }: any) {
	return (
		<div className={styles.field}>
			<TextField
				select
				fullWidth
				label={label}
				value={value}
				onChange={onChange}
			>
				{LibraryTagKeys.map((key) => (
					<MenuItem key={key} value={key}>
						{key}
					</MenuItem>
				))}
			</TextField>
		</div>
	);
}

function TagValueSelect({
	label,
	value,
	options,
	disabled,
	allLabel,
	onChange,
}: any) {
	return (
		<div className={styles.field}>
			<TextField
				select
				fullWidth
				label={label}
				value={value}
				onChange={onChange}
				disabled={disabled}
			>
				{options.map((option: any) => (
					<MenuItem key={option} value={option}>
						{option}
					</MenuItem>
				))}
				<MenuItem value="">
					<em>{allLabel}</em>
				</MenuItem>
			</TextField>
		</div>
	);
}

export default function BatchDialog({ open, onClose, tags, loadTags }: any) {
	const translations = useTranslations();
	const [processing, setProcessing] = useState(false);
	const [calculating, setCalculating] = useState(false);
	const [previewData, setPreviewData] = useState<any>(null);

	const [filterKey, setFilterKey] = useState("");
	const [filterValue, setFilterValue] = useState("");
	const [sourceKey, setSourceKey] = useState("");
	const [sourceValue, setSourceValue] = useState("");
	const [destKey, setDestKey] = useState("");
	const [destValue, setDestValue] = useState("");

	useEffect(() => {
		if (open) {
			setFilterKey("");
			setFilterValue("");
			setSourceKey("");
			setSourceValue("");
			setDestKey("");
			setDestValue("");
			setPreviewData(null);
		}
	}, [open]);

	const uniqueValues = useMemo(() => {
		const values: Record<string, any> = {};
		LibraryTagKeys.forEach((key) => {
			values[key] = new Set<any>();
		});
		tags.forEach((tag: any) => {
			LibraryTagKeys.forEach((key) => {
				if (tag[key]) {
					values[key].add(tag[key]);
				}
			});
		});
		return values;
	}, [tags]);

	const getUniqueValues = (key: any) => {
		if (!key || !uniqueValues[key]) return [];
		return Array.from(uniqueValues[key]).sort();
	};
	const matchesTag = (tag: any) => {
		const matchesFilter = !filterKey || tag[filterKey] === filterValue;
		const matchesSource =
			tag.hasOwnProperty(sourceKey) &&
			(!sourceValue || tag[sourceKey] === sourceValue);
		return matchesFilter && matchesSource;
	};

	const handlePreview = () => {
		setCalculating(true);
		try {
			const affectedItems = tags.filter(matchesTag);

			const files: Record<string, any> = {};
			affectedItems.forEach((tag: any) => {
				if (!files[tag.path]) {
					files[tag.path] = [];
				}
				files[tag.path].push(tag);
			});

			const changes = Object.entries(files).map(([path, fileTags]) => ({
				path,
				count: fileTags.length,
				items: fileTags.map(
					(t: any) => t.article || t.title || t.name || t._id,
				),
			}));

			setPreviewData(changes);
		} catch (err: any) {
			structuredLogger.error(err);
		} finally {
			setCalculating(false);
		}
	};

	const handleUpdate = async () => {
		setProcessing(true);
		try {
			// 1. Update tags.json local state copy
			// Note: We need to deep copy because we are modifying nested props potentially?
			// Actually tags array is flat objects.

			const relevantTags = tags.filter(matchesTag);

			const filePaths = Array.from(
				new Set(relevantTags.map((t: any) => t.path)),
			);

			// Update items in files
			for (const relativePath of filePaths) {
				const filePath = makePath(LIBRARY_LOCAL_PATH, relativePath);
				if (await storage.exists(filePath)) {
					const content = await storage.readFile(filePath);
					const data = JSON.parse(content);

					const relevantIds = relevantTags
						.filter((t: any) => t.path === relativePath)
						.map((t: any) => t._id);

					const updateItem = createBatchTagUpdater(
						relevantIds,
						matchesTag,
						sourceKey,
						destKey,
						destValue,
					);
					const updatedFile = updateFileItems(data, updateItem);

					if (updatedFile.changed) {
						await storage.writeFile(
							filePath,
							JSON.stringify(updatedFile.data, null, 2),
						);
					}
				}
			}

			// Update tags.json
			const tagsPath = makePath(LIBRARY_LOCAL_PATH, "tags.json");
			// We can reuse the loadTags from parent or just replicate logic
			// But better to update the tags array and save it.
			const updatedTags = tags.map((tag: any) => {
				if (matchesTag(tag)) {
					const newTag = { ...tag };
					const originalValue = newTag[sourceKey];
					delete newTag[sourceKey];
					newTag[destKey] = destValue || originalValue;
					return newTag;
				}
				return tag;
			});
			await storage.writeFile(tagsPath, JSON.stringify(updatedTags, null, 2));
			await bumpLibraryCounter();

			if (loadTags) {
				await loadTags();
			}

			onClose();
		} catch (err: any) {
			structuredLogger.error(err);
		} finally {
			setProcessing(false);
		}
	};

	const isValid = sourceKey && destKey;

	return (
		<Dialog
			open={open}
			onClose={() => !processing && onClose()}
			maxWidth="md"
			fullWidth
		>
			<DialogTitle>{translations.BATCH_UPDATE_TAGS}</DialogTitle>
			<DialogContent dividers>
				<div className={styles.container}>
					<div className={styles.section}>
						<Typography variant="subtitle2">
							{translations.FILTER_CONDITION}
						</Typography>
						<TagKeySelect
							label={translations.KEY}
							value={filterKey}
							onChange={(e: any) => {
								setFilterKey(e.target.value);
								setFilterValue("");
								setPreviewData(null);
							}}
						/>
						<TagValueSelect
							label={translations.VALUE}
							value={filterValue}
							options={getUniqueValues(filterKey)}
							disabled={!filterKey}
							allLabel={translations.ALL}
							onChange={(e: any) => {
								setFilterValue(e.target.value);
								setPreviewData(null);
							}}
						/>
					</div>

					<div className={styles.section}>
						<Typography variant="subtitle2">
							{translations.CHANGE_FROM}
						</Typography>
						<TagKeySelect
							label={translations.SOURCE_KEY}
							value={sourceKey}
							onChange={(e: any) => {
								setSourceKey(e.target.value);
								setSourceValue("");
								setPreviewData(null);
							}}
						/>
						<TagValueSelect
							label={translations.SOURCE_VALUE}
							value={sourceValue}
							options={getUniqueValues(sourceKey)}
							disabled={!sourceKey}
							allLabel={translations.ALL}
							onChange={(e: any) => {
								setSourceValue(e.target.value);
								setPreviewData(null);
							}}
						/>
					</div>

					<div className={styles.section}>
						<Typography variant="subtitle2">
							{translations.CHANGE_TO}
						</Typography>
						<TagKeySelect
							label={translations.DESTINATION_KEY}
							value={destKey}
							onChange={(e: any) => setDestKey(e.target.value)}
						/>
						<div className={styles.field}>
							<TextField
								fullWidth
								label={translations.DESTINATION_VALUE}
								value={destValue}
								onChange={(e: any) => setDestValue(e.target.value)}
							/>
						</div>
					</div>
				</div>

				<Box className={dialog.flexCenterMy2}>
					<Button
						variant="outlined"
						onClick={handlePreview}
						disabled={!isValid || calculating || processing}
					>
						{translations.PREVIEW}
					</Button>
				</Box>

				{calculating && (
					<Box className={dialog.flexCenterP2}>
						<CircularProgress />
					</Box>
				)}

				{previewData && (
					<Box className={styles.previewContainer}>
						<List dense>
							{previewData.length === 0 ? (
								<ListItem>
									<ListItemText primary={translations.NO_MATCHING_ITEMS} />
								</ListItem>
							) : (
								previewData.map((item: any, index: any) => (
									<React.Fragment key={index}>
										<PreviewItem item={item} translations={translations} />
										{index < previewData.length - 1 && <Divider />}
									</React.Fragment>
								))
							)}
						</List>
						{previewData.length > 0 && (
							<Box className={styles.previewFooter}>
								<Typography variant="caption">
									{translations.TOTAL_FILES}: {previewData.length} |
									{translations.TOTAL_ITEMS}:{" "}
									{previewData.reduce(
										(acc: any, curr: any) => acc + curr.count,
										0,
									)}
								</Typography>
							</Box>
						)}
					</Box>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={() => !processing && onClose()}>
					{translations.CANCEL}
				</Button>
				<Button
					onClick={handleUpdate}
					variant="contained"
					disabled={!previewData || previewData.length === 0 || processing}
					startIcon={<EditAttributesIcon />}
				>
					{processing ? translations.UPDATING : translations.UPDATE}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function PreviewItem({ item, translations }: any) {
	const [open, setOpen] = useState(false);

	return (
		<>
			<ListItem
				secondaryAction={
					<IconButton edge="end" onClick={() => setOpen(!open)}>
						{open ? <ExpandLess /> : <ExpandMore />}
					</IconButton>
				}
			>
				<ListItemText
					primary={item.path}
					secondary={`${translations.MATCHING_ITEMS}: ${item.count}`}
				/>
			</ListItem>
			<Collapse in={open} timeout="auto" unmountOnExit>
				<List component="div" disablePadding dense>
					{item.items.map((subItem: any, idx: any) => (
						<ListItem key={idx} className={styles.previewSubItem}>
							<ListItemText primary={subItem} />
						</ListItem>
					))}
				</List>
			</Collapse>
		</>
	);
}
