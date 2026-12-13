type StorageItemType = "file" | "dir";

export interface StorageItem {
	id: string;
	name: string;
	type: StorageItemType;
	path?: string;
	size?: number;
	mtimeMs?: number;
	stat?: {
		type?: StorageItemType;
		size?: number;
		mtimeMs?: number;
	};
}

export interface SessionMetadata {
	items: StorageItem[];
	tags: Record<string, unknown>;
	durations: Record<string, unknown>;
	summaries: Record<string, unknown>;
	transcriptions: Record<string, unknown>;
}

export interface Session {
	id: string;
	name?: string;
	group?: string;
	year?: string | number;
	type?: string;
	[key: string]: unknown;
}
