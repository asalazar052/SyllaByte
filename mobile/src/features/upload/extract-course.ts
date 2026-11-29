import { readPdf } from '@/features/pdf-reader/reader';
import { PdfReaderError, type ReaderProgress, type ReadOptions } from '@/features/pdf-reader/types';

import type { ExtractionResult, ProcessingPhase } from './extraction-state';
import { parseSyllabus } from './parsing/parse-syllabus';

type Options = {
	signal: AbortSignal;
	onProgress: (phase: ProcessingPhase, progress?: ReaderProgress) => void;
};
type ReadPdf = (uri: string, options?: ReadOptions) => ReturnType<typeof readPdf>;
export function createCourseExtractor(read: ReadPdf) {
	return async (uri: string, options: Options): Promise<ExtractionResult> => {
		function check() {
			if (options.signal.aborted)
				throw new PdfReaderError(
					'CANCELLED',
					'Extraction cancelled. Tap Extract course details to try again.',
				);
		}
		check();
		const document = await read(uri, {
			signal: options.signal,
			onProgress(progress) {
				check();
				options.onProgress(
					progress.stage === 'opening'
						? 'preparing'
						: progress.stage === 'complete'
							? 'extracting'
							: 'reading',
					progress,
				);
			},
		});
		check();
		options.onProgress('extracting');
		// Give the progress screen a frame before doing bounded, synchronous text analysis.
		await new Promise<void>((resolve) => setTimeout(resolve, 0));
		check();
		const result = parseSyllabus(document);
		check();
		return result;
	};
}
export const extractCourse = createCourseExtractor(readPdf);
