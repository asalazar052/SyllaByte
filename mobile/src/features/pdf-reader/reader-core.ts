import {
	type NativeReader,
	type PdfPageResult,
	PdfReaderError,
	type PdfReadResult,
	type ReadOptions,
} from './types';

export const MAX_PDF_BYTES = 25 * 1024 * 1024;
export const MAX_PDF_PAGES = 100;

export function needsOcr(text: string) {
	const characters = Array.from(text);
	const letters = characters.filter((value) => /[\p{L}\p{N}]/u.test(value)).length;
	const bad = characters.filter((value) =>
		/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/u.test(value),
	).length;
	return letters < 20 || bad / Math.max(1, characters.length) > 0.05;
}

const messages = {
	UNAVAILABLE: 'Install a new development build to use the PDF reader.',
	MISSING: 'The selected PDF is no longer available. Choose it again.',
	EMPTY: 'This PDF is empty. Choose another file.',
	TOO_LARGE: 'Choose a PDF smaller than or equal to 25 MiB.',
	TOO_MANY_PAGES: 'Choose a PDF with 100 pages or fewer.',
	PASSWORD_REQUIRED: 'This PDF needs a password. Choose an unlocked copy.',
	MALFORMED: 'This file is not a readable PDF. It may be damaged.',
	CANCELLED: 'Reading cancelled. Retry to start again.',
	READ_FAILED: 'The PDF could not be read. Try again or choose another file.',
} as const;

export function readerError(cause: unknown): PdfReaderError {
	if (cause instanceof PdfReaderError) return cause;
	const value = cause as { code?: string; message?: string } | null;
	const code = Object.keys(messages).find(
		(key) =>
			value?.code === key ||
			value?.code === `ERR_${key}` ||
			value?.message?.includes(`${key}:`),
	) as keyof typeof messages | undefined;
	return new PdfReaderError(code ?? 'READ_FAILED', messages[code ?? 'READ_FAILED']);
}

export type ReaderFiles = {
	prepare(uri: string, jobId: string): Promise<string>;
	remove(jobId: string): Promise<void>;
};

/** Injectable boundary keeps orchestration tests independent of native mocks and app state. */
export function createPdfReader(native: NativeReader | null, files: ReaderFiles) {
	let active: AbortController | undefined;
	let tail: Promise<unknown> = Promise.resolve();
	let sequence = 0;
	return function readPdf(uri: string, options: ReadOptions = {}): Promise<PdfReadResult> {
		active?.abort();
		const controller = new AbortController();
		active = controller;
		const relayAbort = () => controller.abort();
		options.signal?.addEventListener('abort', relayAbort, { once: true });
		if (options.signal?.aborted) controller.abort();
		const jobId = `reader-${Date.now()}-${++sequence}`;
		function check() {
			if (controller.signal.aborted)
				throw new PdfReaderError('CANCELLED', messages.CANCELLED);
		}
		const run = async (): Promise<PdfReadResult> => {
			const started = Date.now();
			let attemptedOpen = false;
			try {
				check();
				if (!native) throw new PdfReaderError('UNAVAILABLE', messages.UNAVAILABLE);
				options.onProgress?.({ jobId, page: 0, pageCount: 0, stage: 'opening' });
				check();
				const copy = await files.prepare(uri, jobId);
				check();
				attemptedOpen = true;
				const { pageCount } = await native.open(jobId, copy);
				check();
				if (!Number.isInteger(pageCount) || pageCount < 1)
					throw new PdfReaderError('MALFORMED', messages.MALFORMED);
				if (pageCount > MAX_PDF_PAGES)
					throw new PdfReaderError('TOO_MANY_PAGES', messages.TOO_MANY_PAGES);
				const forced = options.forceOcrPage;
				if (
					forced !== undefined &&
					(!Number.isInteger(forced) || forced < 1 || forced > pageCount)
				)
					throw new PdfReaderError('READ_FAILED', 'The requested page does not exist.');
				const pages: PdfPageResult[] = [];
				for (let page = forced ?? 1; page <= (forced ?? pageCount); page++) {
					check();
					const pageStarted = Date.now();
					let result: PdfPageResult | undefined;
					let method: 'embedded' | 'ocr' = forced ? 'ocr' : 'embedded';
					try {
						if (!forced) {
							options.onProgress?.({ jobId, page, pageCount, stage: 'embedded' });
							check();
							try {
								result = await native.readPage(jobId, page, 'embedded');
							} catch {
								// A broken text layer can still have a readable rendered page.
							}
							check();
						}
						if (forced || !result || needsOcr(result.text)) {
							method = 'ocr';
							options.onProgress?.({ jobId, page, pageCount, stage: 'ocr' });
							check();
							try {
								result = await native.readPage(jobId, page, 'ocr');
							} catch {
								if (!result?.text.trim()) throw new Error('OCR failed');
								result = {
									...result,
									warnings: [
										...result.warnings,
										'OCR failed; embedded text may be incomplete.',
									],
								};
							}
						}
						check();
					} catch (cause) {
						check();
						result = {
							page,
							width: 0,
							height: 0,
							text: '',
							spans: [],
							method,
							status: 'failed',
							warnings: [readerError(cause).message],
							elapsedMs: 0,
						};
					}
					const finished = { ...result!, elapsedMs: Date.now() - pageStarted };
					pages.push(finished);
					options.onPage?.(finished);
				}
				check();
				options.onProgress?.({
					jobId,
					page: forced ?? pageCount,
					pageCount,
					stage: 'complete',
				});
				return {
					pages,
					pageCount,
					elapsedMs: Date.now() - started,
					warnings: pages.some((page) => page.status === 'failed' || page.warnings.length)
						? [
								'Some pages could not be fully read. Inspect page warnings before using this text.',
							]
						: [],
				};
			} catch (cause) {
				throw readerError(cause);
			} finally {
				// Cancellation waits for the native call to finish before deleting its source file.
				try {
					if (attemptedOpen) await native?.close(jobId);
				} finally {
					try {
						await files.remove(jobId);
					} finally {
						options.signal?.removeEventListener('abort', relayAbort);
						if (active === controller) active = undefined;
					}
				}
			}
		};
		const task = tail.catch(() => {}).then(run);
		tail = task;
		return task;
	};
}
