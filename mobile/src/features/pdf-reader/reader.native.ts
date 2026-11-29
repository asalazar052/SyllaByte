import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';

import { createPdfReader, MAX_PDF_BYTES } from './reader-core';
import { type NativeReader, PdfReaderError } from './types';

const native = requireOptionalNativeModule<NativeReader>('SyllabusReader');
export const readerAvailable = native !== null;
export const readPdf = createPdfReader(native, {
	async prepare(uri, jobId) {
		if (!uri.startsWith('file://'))
			throw new PdfReaderError(
				'MISSING',
				'Choose a locally cached PDF from the file picker.',
			);
		const source = new File(uri);
		if (!source.exists) throw new PdfReaderError('MISSING', 'Choose the PDF again.');
		if (source.size === 0) throw new PdfReaderError('EMPTY', 'This PDF is empty.');
		if (source.size > MAX_PDF_BYTES)
			throw new PdfReaderError('TOO_LARGE', 'Choose a PDF of 25 MiB or less.');
		const directory = new Directory(Paths.cache, jobId);
		directory.create({ intermediates: true });
		const copy = new File(directory, 'source.pdf');
		await source.copy(copy);
		if (copy.size > MAX_PDF_BYTES)
			throw new PdfReaderError('TOO_LARGE', 'Choose a PDF of 25 MiB or less.');
		return copy.uri;
	},
	async remove(jobId) {
		const directory = new Directory(Paths.cache, jobId);
		if (directory.exists) directory.delete();
	},
});
