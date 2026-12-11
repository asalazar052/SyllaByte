import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { semesters } from '@/db/schema';
import { isoToDate } from '@/lib/format';

// Sets when a semester starts and ends, or clears both (`null`). The dates go together: a semester has both or
// neither, and it ends after it starts, the same rules the table enforces. Office hours repeat only between
// them, and Home counts the weeks from them.
export function updateSemesterDates(
	id: number,
	dates: { startDate: string; endDate: string } | null,
) {
	if (dates) {
		if (!isoToDate(dates.startDate) || !isoToDate(dates.endDate))
			throw new Error('Enter a valid start and end date.');
		if (dates.endDate <= dates.startDate)
			throw new Error('The end date must be after the start date.');
	}
	const result = db
		.update(semesters)
		.set({ startDate: dates?.startDate ?? null, endDate: dates?.endDate ?? null })
		.where(eq(semesters.id, id))
		.run();
	if (result.changes !== 1) throw new Error('This semester is no longer available.');
}
