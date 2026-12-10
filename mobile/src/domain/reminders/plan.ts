// Works out which reminders to schedule. It takes plain data, so it needs neither the app nor the device.
import { formatLongDate } from '@/lib/dates';
import { formatTime, joinParts } from '@/lib/format';

import { type EventType, eventTypeLabel } from '../event-types';
import { dueNowText } from '../notifications/text';
import {
	dueFireTime,
	type EventReminderFields,
	reminderFireTime,
	type ReminderSettings,
	resolveReminder,
} from './resolve';

export type ReminderEvent = EventReminderFields & {
	id: number;
	title: string;
	type: EventType;
	// 'YYYY-MM-DD'
	date: string;
	// Minutes after midnight, if the item has a time.
	startTime: number | null;
	location: string | null;
	course: { code: string } | null;
};

export type PlannedReminder = {
	// Stable for an item, so a reminder can be found and replaced.
	identifier: string;
	eventId: number;
	fireAt: Date;
	title: string;
	body: string;
};

export const REMINDER_ID_PREFIX = 'reminder-';

// The one that goes off at the item's own time is kept apart from the one ahead of it.
const dueIdentifier = (eventId: number) => `${REMINDER_ID_PREFIX}${eventId}-due`;

// iOS keeps at most 64 scheduled notifications and drops the rest, so only the soonest are scheduled. The
// others are picked up the next time reminders are synced, which happens each time the app opens.
export const MAX_SCHEDULED = 60;

export function planReminders(
	events: ReminderEvent[],
	settings: ReminderSettings,
	now: Date,
): PlannedReminder[] {
	const planned: PlannedReminder[] = [];
	for (const event of events) {
		const reminder = resolveReminder(event, settings);
		const reminderAt = reminder.enabled ? reminderFireTime(event.date, reminder).at : null;
		if (reminderAt && reminderAt.getTime() > now.getTime()) {
			planned.push({
				identifier: `${REMINDER_ID_PREFIX}${event.id}`,
				eventId: event.id,
				fireAt: reminderAt,
				title: event.title,
				body: joinParts(
					event.course?.code,
					eventTypeLabel(event.type),
					`${formatLongDate(event.date)}${event.startTime === null ? '' : ` at ${formatTime(event.startTime)}`}`,
				),
			});
		}
		// The item also goes off at its own time, whatever its reminder is, unless due date notifications are off. If a reminder lands on that very
		// moment, it already says everything this would.
		const due = dueFireTime(event.date, event.startTime, settings);
		if (
			settings.dueNotificationsEnabled &&
			due.at.getTime() > now.getTime() &&
			due.at.getTime() !== reminderAt?.getTime()
		) {
			planned.push({
				identifier: dueIdentifier(event.id),
				eventId: event.id,
				fireAt: due.at,
				...dueNowText(event),
			});
		}
	}
	return planned.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime()).slice(0, MAX_SCHEDULED);
}
