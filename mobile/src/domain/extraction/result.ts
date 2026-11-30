import type { CourseDraft, ExtractionSource } from '../course-draft';

// What reading a syllabus produces: the draft for the user to review, plus where in the PDF each value came from
// and anything worth warning about.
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
