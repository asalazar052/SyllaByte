import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { DateField } from '@/components/ui/date-field';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { Screen } from '@/components/ui/screen';
import { semesterQuery } from '@/db/queries';
import { type Semester } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { updateSemesterDates } from '@/domain/commands';
import { addDays, toIsoDate } from '@/lib/dates';
import { isoToDate } from '@/lib/format';

// Where a semester's start and end dates are set. Office hours repeat only between them, and Home counts the
// weeks of the semester from them.
export function EditSemesterScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const semesterId = Number.isInteger(Number(id)) ? Number(id) : 0;
	const { data: semester, updatedAt } = useQuery(semesterQuery(semesterId), [semesterId]);
	return (
		<Screen>
			<PageHeader
				parent="SETTINGS"
				backLabel="Back to settings"
				onBack={() => goBackOr('/settings')}
				title={semester?.name ?? 'Semester'}
				description="Set when this semester starts and ends."
			/>
			{updatedAt === undefined ? null : !semester ? (
				<AppCard>
					<AppText variant="heading">Semester not found</AppText>
					<AppText>This semester could not be found. It may have been deleted.</AppText>
				</AppCard>
			) : (
				<SemesterForm semester={semester} />
			)}
		</Screen>
	);
}

// Starts from the saved dates and writes them back only on Save.
function SemesterForm({ semester }: { semester: Semester }) {
	const [start, setStart] = useState(semester.startDate);
	const [end, setEnd] = useState(semester.endDate);
	const [error, setError] = useState<string>();
	// Saving only appears once the dates differ from what is saved.
	const changed = start !== semester.startDate || end !== semester.endDate;

	function chooseStart(date: Date) {
		const iso = toIsoDate(date);
		setStart(iso);
		// A start picked after the end pushes the end out, so the pair never has to be fixed by hand.
		if (end === null || end <= iso) setEnd(addDays(iso, 7 * 15));
	}

	function save() {
		if (start === null || end === null) {
			// Both or neither: a half-set semester has nothing to repeat between.
			if (start !== null || end !== null) {
				setError('Set both a start and an end date, or clear them.');
				return;
			}
		}
		try {
			updateSemesterDates(
				semester.id,
				start !== null && end !== null ? { startDate: start, endDate: end } : null,
			);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : 'Could not save these dates.');
			return;
		}
		goBackOr('/settings');
	}

	return (
		<>
			<View className="gap-3.5">
				<AppText variant="eyebrow" className="text-sylla-blue">
					SEMESTER DATES
				</AppText>
				<View className="rounded-small border border-sylla-border bg-sylla-surface px-3.5">
					<DateField
						label="Start date"
						value={start === null ? null : isoToDate(start)}
						onChange={chooseStart}
					/>
					<View className="h-px bg-sylla-border" />
					<DateField
						label="End date"
						value={end === null ? null : isoToDate(end)}
						onChange={(date) => setEnd(toIsoDate(date))}
					/>
				</View>
				{start !== null || end !== null ? (
					<AppButton
						label="Clear dates"
						variant="tertiary"
						onPress={() => {
							setStart(null);
							setEnd(null);
							setError(undefined);
						}}
					/>
				) : null}
				{error ? (
					<AppText
						variant="caption"
						className="text-sylla-brown"
						accessibilityLiveRegion="polite"
					>
						{error}
					</AppText>
				) : null}
			</View>
			<AppButton
				label="View courses"
				variant="secondary"
				icon="graduationCap"
				onPress={() =>
					router.push({ pathname: '/courses', params: { semester: semester.id } })
				}
			/>
			{/* Keeps the button at the bottom of a short screen. */}
			<View className="flex-1" />
			{changed && <AppButton label="Save changes" onPress={save} />}
		</>
	);
}
