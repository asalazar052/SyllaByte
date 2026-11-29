import type { ReaderProgress } from '@/features/pdf-reader/types';
import type { CourseDraft, ExtractionSource } from '@/lib/review-draft';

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
export type ExtractionResult = {
	draft: CourseDraft;
	warnings: string[];
	sources: Partial<
		Record<
			Exclude<keyof CourseDraft, 'dates' | 'materials' | 'grading' | 'appearance'>,
			ExtractionSource
		>
	>;
	pageCount: number;
};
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
