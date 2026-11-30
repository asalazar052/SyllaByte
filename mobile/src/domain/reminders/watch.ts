import { onTablesChanged } from '@/db/change-bus';
import { courses, events, settings } from '@/db/schema';

// Runs `run` whenever something a reminder depends on changes: the items, the reminder settings, or a course (a
// scheduled reminder names its course by code). Returns a function that stops it.
export function onRemindersChanged(run: () => void) {
	return onTablesChanged([events, settings, courses], run);
}
