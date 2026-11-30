import type { CourseDraft } from '@/domain/course-draft';
import type { ExtractionResult } from '@/domain/extraction/result';
import type { ReaderProgress } from '@/features/pdf-reader';

export const processingStages = [
	{ phase: 'preparing', label: 'Preparing PDF', detail: 'Opening your syllabus on this device.' },
	{ phase: 'reading', label: 'Reading syllabus', detail: 'Recovering text from each page.' },
	{
		phase: 'extracting',
		label: 'Organizing details',
		detail: 'Finding course information, dates, materials, and grading weights.',
	},
] as const;
export type ProcessingPhase = (typeof processingStages)[number]['phase'];
export type ExtractionPhase = 'idle' | ProcessingPhase | 'ready';
export type ExtractionState = {
	phase: ExtractionPhase;
	jobId: number | null;
	startedAt: number | null;
	progress: ReaderProgress | null;
	result: ExtractionResult | null;
};
export const initialExtraction: ExtractionState = {
	phase: 'idle',
	jobId: null,
	startedAt: null,
	progress: null,
	result: null,
};
type ExtractionAction =
	| { type: 'start'; jobId: number; now: number }
	| { type: 'progress'; jobId: number; phase: ProcessingPhase; progress?: ReaderProgress }
	| { type: 'complete'; jobId: number; result: ExtractionResult }
	| { type: 'reset' }
	| { type: 'edit'; draft: CourseDraft };

export function extractionReducer(
	state: ExtractionState,
	action: ExtractionAction,
): ExtractionState {
	if (action.type === 'reset') return initialExtraction;
	if (action.type === 'start')
		return {
			...initialExtraction,
			phase: 'preparing',
			startedAt: action.now,
			jobId: action.jobId,
		};
	if (action.type === 'edit')
		return state.phase === 'ready' && state.result
			? { ...state, result: { ...state.result, draft: action.draft } }
			: state;
	if (state.jobId !== action.jobId || state.phase === 'idle' || state.phase === 'ready')
		return state;
	if (action.type === 'progress')
		return { ...state, phase: action.phase, progress: action.progress ?? state.progress };
	return { ...state, phase: 'ready', progress: null, result: action.result };
}

// How far along an upload is, from 0 to 1. While pages are being read it follows the reader, which reports each
// page as it starts (so a page counts as done once the next one begins); the other stages sit at fixed points
// around that.
const PREPARING = 0.05;
const READING_SPAN = 0.85;
const EXTRACTING = 0.93;
export function processingProgress(extraction: ExtractionState) {
	if (extraction.phase === 'ready') return 1;
	if (extraction.phase === 'extracting') return EXTRACTING;
	if (extraction.phase === 'reading') {
		const reading = extraction.progress;
		if (!reading?.pageCount) return PREPARING;
		return PREPARING + READING_SPAN * ((reading.page - 1) / reading.pageCount);
	}
	return PREPARING;
}
