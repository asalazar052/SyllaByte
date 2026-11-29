/** Coordinates are relative to the displayed crop box, after rotation, with top-left origin. */
export type TextBounds = { x: number; y: number; width: number; height: number };
export type PdfSpan = {
	text: string;
	bounds: TextBounds;
	order: number;
	/** Recognition confidence, not confidence in course/deadline interpretation. */
	confidence: number | null;
};
export type ReadMethod = 'embedded' | 'ocr';
export type PdfPageResult = {
	page: number;
	width: number;
	height: number;
	text: string;
	spans: PdfSpan[];
	method: ReadMethod;
	status: 'readable' | 'empty' | 'failed';
	warnings: string[];
	elapsedMs: number;
};
export type PdfReadResult = {
	pages: PdfPageResult[];
	pageCount: number;
	warnings: string[];
	elapsedMs: number;
};
export type ReaderProgress = {
	jobId: string;
	page: number;
	pageCount: number;
	stage: 'opening' | 'embedded' | 'ocr' | 'complete';
};
export type ReadOptions = {
	signal?: AbortSignal;
	onProgress?: (progress: ReaderProgress) => void;
	onPage?: (page: PdfPageResult) => void;
	/** Re-read this one-based page through OCR; other pages aren't processed. */
	forceOcrPage?: number;
};
export type ReaderErrorCode =
	| 'UNAVAILABLE'
	| 'MISSING'
	| 'EMPTY'
	| 'TOO_LARGE'
	| 'TOO_MANY_PAGES'
	| 'PASSWORD_REQUIRED'
	| 'MALFORMED'
	| 'CANCELLED'
	| 'READ_FAILED';
export class PdfReaderError extends Error {
	constructor(
		public readonly code: ReaderErrorCode,
		message: string,
	) {
		super(message);
		this.name = 'PdfReaderError';
	}
}

/** Private native boundary: all document access is serialized; close waits for in-flight work. */
export type NativeReader = {
	open(jobId: string, uri: string): Promise<{ pageCount: number }>;
	readPage(jobId: string, page: number, method: ReadMethod): Promise<PdfPageResult>;
	close(jobId: string): Promise<void>;
};
