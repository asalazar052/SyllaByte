import { PdfReaderError, type PdfReadResult, type ReadOptions } from './types';

export const readerAvailable = false;
export async function readPdf(_uri: string, _options?: ReadOptions): Promise<PdfReadResult> {
	throw new PdfReaderError(
		'UNAVAILABLE',
		'Open a new iOS or Android development build to use the PDF reader.',
	);
}
