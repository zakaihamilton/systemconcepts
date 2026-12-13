import { blobToBase64, shrinkImage, thumbnailify } from "./image";

function mockImage(width: number, height: number, fail = false) {
	global.Image = class {
		width = 0;
		height = 0;
		onload: (() => void) | null = null;
		onerror: ((error?: unknown) => void) | null = null;
		set src(_value: any) {
			if (fail) {
				this.onerror?.();
				return;
			}
			this.width = width;
			this.height = height;
			this.onload?.();
		}
	} as unknown as typeof Image;
}

function mockFileReader(
	result: string | ArrayBuffer | null,
	event: "load" | "loadend" | "error",
	error?: Error,
) {
	global.FileReader = class {
		result: string | ArrayBuffer | null = null;
		onload: (() => void) | null = null;
		onloadend: (() => void) | null = null;
		onerror: ((error?: unknown) => void) | null = null;
		addEventListener(name: string, handler: any) {
			this[`on${name}`] = handler;
		}
		readAsDataURL(_blob: any) {
			this.result = result;
			if (event === "error") this.onerror?.(error);
			else if (event === "loadend") this.onloadend?.();
			else this.onload?.();
		}
	} as unknown as typeof FileReader;
}

describe("thumbnailify", () => {
	const originalImage = global.Image;
	const originalCreateElement = document.createElement.bind(document);
	let canvasMock: any;
	let toBlobMock: any;
	let createElementSpy: any;

	beforeEach(() => {
		toBlobMock = jest.fn((callback) =>
			callback(new Blob(["thumb"], { type: "image/webp" })),
		);
		canvasMock = {
			width: 0,
			height: 0,
			getContext: jest.fn(() => ({ drawImage: jest.fn() })),
			toBlob: toBlobMock,
		};
		createElementSpy = jest
			.spyOn(document, "createElement")
			.mockImplementation((tag) => {
				if (tag === "canvas") return canvasMock;
				return originalCreateElement(tag);
			});
	});

	afterEach(() => {
		global.Image = originalImage;
		asMock(createElementSpy).mockRestore();
	});

	it("scales the image down to fit within maxSize", async () => {
		mockImage(1200, 600);

		const result = await thumbnailify("data:image/png;base64,AAAA", 600);

		expect(result).toBeInstanceOf(Blob);
		expect(canvasMock.width).toBe(600);
		expect(canvasMock.height).toBe(300);
		expect(toBlobMock).toHaveBeenCalledWith(
			expect.any(Function),
			"image/webp",
			0.8,
		);
	});

	it("does not upscale an image smaller than maxSize", async () => {
		mockImage(100, 50);

		await thumbnailify("data:image/png;base64,AAAA", 600);

		expect(canvasMock.width).toBe(100);
		expect(canvasMock.height).toBe(50);
	});

	it("rejects when the image fails to load", async () => {
		mockImage(0, 0, true);

		await expect(thumbnailify("bad-data")).rejects.toThrow(
			"Failed to load image for thumbnail generation",
		);
	});
});

describe("shrinkImage", () => {
	const originalImage = global.Image;
	const originalFileReader = global.FileReader;
	const originalCreateElement = document.createElement.bind(document);
	let createElementSpy: any;

	beforeEach(() => {
		createElementSpy = jest
			.spyOn(document, "createElement")
			.mockImplementation((tag) => {
				if (tag === "canvas") {
					return {
						width: 0,
						height: 0,
						getContext: () => ({ drawImage: jest.fn() }),
						toBlob: (callback: any) =>
							callback(new Blob(["thumb"], { type: "image/webp" })),
					};
				}
				return originalCreateElement(tag);
			});
		mockImage(100, 100);
	});

	afterEach(() => {
		global.Image = originalImage;
		global.FileReader = originalFileReader;
		asMock(createElementSpy).mockRestore();
	});

	it("resolves with a thumbnail blob once the buffer is read", async () => {
		mockFileReader("data:image/png;base64,AAAA", "load");

		const result = await shrinkImage(new Blob(["source"]));
		expect(result).toBeInstanceOf(Blob);
	});

	it("rejects when reading the buffer fails", async () => {
		mockFileReader(null, "error", new Error("read failed"));

		await expect(shrinkImage(new Blob(["source"]))).rejects.toBeInstanceOf(
			Error,
		);
	});
});

describe("blobToBase64", () => {
	const originalFileReader = global.FileReader;

	afterEach(() => {
		global.FileReader = originalFileReader;
	});

	it("resolves with the base64 data URL", async () => {
		mockFileReader("data:image/png;base64,AAAA", "loadend");

		const result = await blobToBase64(new Blob(["source"]));
		expect(result).toBe("data:image/png;base64,AAAA");
	});

	it("rejects when the blob cannot be read", async () => {
		mockFileReader(null, "error");

		await expect(blobToBase64(new Blob(["source"]))).rejects.toThrow(
			"Failed to convert blob to base64",
		);
	});
});
