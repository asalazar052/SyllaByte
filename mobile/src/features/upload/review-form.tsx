import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { DateField } from '@/components/ui/date-field';
import { DaysField } from '@/components/ui/days-field';
import { SourceNote } from '@/components/ui/source-note';
import { TextField } from '@/components/ui/text-field';
import { TimeField, TimeRangeField } from '@/components/ui/time-range-field';
import type { CourseDraft } from '@/domain/course-draft';
import { GradingEditor } from '@/features/grades';
import { toIsoDate } from '@/lib/dates';
import { clockToMinutes, isoToDate, minutesToClock } from '@/lib/format';

import { CourseAppearancePicker } from './course-appearance-picker';
import { SemesterField } from './semester-field';
import { useSyllabusPicker } from './syllabus-picker';

const DEFAULT_TIME = 9 * 60;

function Check({
	label,
	checked,
	onPress,
}: {
	label: string;
	checked: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			accessibilityRole="checkbox"
			accessibilityLabel={label}
			accessibilityState={{ checked }}
			onPress={onPress}
			className="min-h-11 flex-row items-center gap-3 py-2"
		>
			<View
				className={`h-6 w-6 items-center justify-center rounded border ${checked ? 'border-sylla-blue bg-sylla-blue' : 'border-sylla-muted bg-sylla-surface'}`}
			>
				<AppText className="text-white">{checked ? '✓' : ''}</AppText>
			</View>
			<AppText className="flex-1">{label}</AppText>
		</Pressable>
	);
}

export function ReviewForm() {
	const { extraction, updateDraft, saving, save, error, clear } = useSyllabusPicker();
	const [includeDetails, setIncludeDetails] = useState(true);
	const [includeProfessor, setIncludeProfessor] = useState(true);
	const draft = extraction.result?.draft;
	if (!draft) return null;
	function update<K extends keyof CourseDraft>(key: K, value: CourseDraft[K]) {
		updateDraft({ ...draft!, [key]: value });
	}
	const text = (
		key: keyof CourseDraft &
			(
				| 'code'
				| 'title'
				| 'credits'
				| 'location'
				| 'professorName'
				| 'professorEmail'
				| 'officeLocation'
			),
		label: string,
	) => (
		<View className="gap-1">
			<TextField
				label={label}
				value={draft[key]}
				onChangeText={(value) => update(key, value)}
				editable={!saving}
			/>
			<SourceNote source={extraction.result?.sources[key]} />
		</View>
	);
	const dateCount = draft.dates.filter((item) => item.include).length;
	const materialCount = draft.materials.filter((item) => item.include).length;
	return (
		<View className="gap-4">
			<AppText variant="section" accessibilityRole="header">
				Review your course
			</AppText>
			<View className="rounded-small bg-sylla-paleBlue p-4">
				<AppText>
					Extraction may be inaccurate. Double-check the information before adding your
					course.
				</AppText>
			</View>
			<AppText className="text-sylla-muted">
				These suggestions come from your PDF. Edit the details and choose what to include.
			</AppText>
			{extraction.result?.warnings.map((warning) => (
				<AppText key={warning} variant="caption" className="text-sylla-brown">
					{warning}
				</AppText>
			))}
			<View pointerEvents={saving ? 'none' : 'auto'} className="gap-4">
				<AppCard>
					<AppText variant="heading">Required course information</AppText>
					<AppText variant="caption" className="text-sylla-muted">
						Required to add your course.
					</AppText>
					{text('code', 'Course code *')}
					{text('title', 'Course title *')}
					<SemesterField
						value={draft.semester}
						onChange={(semester) => update('semester', semester)}
					/>
					<SourceNote source={extraction.result?.sources.semester} />
				</AppCard>
				<CourseAppearancePicker
					code={draft.code}
					title={draft.title}
					semesterName={draft.semester}
					value={draft.appearance}
					onChange={(appearance) => update('appearance', appearance)}
					disabled={saving}
				/>
				{/* A section that can lose height is keyed by its shape, so it is rebuilt when that changes
				    rather than patched. The native date and time pickers inside can otherwise be left
				    behind, overlapping what moves up beneath them. */}
				<AppCard key={`details-${includeDetails}-${draft.startTime === null}`}>
					<AppText variant="heading">Course details · Optional</AppText>
					<Check
						label="Include course details"
						checked={includeDetails}
						onPress={() => setIncludeDetails(!includeDetails)}
					/>
					{includeDetails && (
						<>
							{text('credits', 'Credits')}
							<DaysField
								label="Class days"
								value={draft.days}
								onChange={(value) => update('days', value)}
							/>
							<TimeRangeField
								label="Class time"
								start={draft.startTime}
								end={draft.endTime}
								onChange={(startTime, endTime) =>
									updateDraft({ ...draft, startTime, endTime })
								}
							/>
							<SourceNote
								source={
									extraction.result?.sources.startTime ??
									extraction.result?.sources.days
								}
							/>
							{text('location', 'Class location')}
						</>
					)}
				</AppCard>
				<AppCard key={`professor-${includeProfessor}-${draft.officeStart === null}`}>
					<AppText variant="heading">Professor and office hours · Optional</AppText>
					<Check
						label="Include professor and office hours"
						checked={includeProfessor}
						onPress={() => setIncludeProfessor(!includeProfessor)}
					/>
					{includeProfessor && (
						<>
							{text('professorName', 'Professor name')}
							{text('professorEmail', 'Professor email')}
							<DaysField
								label="Office days"
								value={draft.officeDays}
								onChange={(value) => update('officeDays', value)}
							/>
							<TimeRangeField
								label="Office hours"
								start={draft.officeStart}
								end={draft.officeEnd}
								onChange={(officeStart, officeEnd) =>
									updateDraft({ ...draft, officeStart, officeEnd })
								}
							/>
							<SourceNote
								source={
									extraction.result?.sources.officeStart ??
									extraction.result?.sources.officeDays
								}
							/>
							{text('officeLocation', 'Office location')}
						</>
					)}
				</AppCard>
				<AppCard>
					<AppText variant="heading">Grading breakdown · Optional</AppText>
					<AppText variant="caption" className="text-sylla-muted">
						These categories will create your grade calculator. Check the weights
						against your syllabus; you can finish setup after saving the course.
					</AppText>
					<GradingEditor
						value={draft.grading}
						onChange={(grading) => update('grading', grading)}
						disabled={saving}
					/>
				</AppCard>
				<AppCard>
					<AppText variant="heading">Important dates · Optional</AppText>
					<AppText variant="caption" className="text-sylla-muted">
						Leave the time off for a date-only event.
					</AppText>
					{draft.dates.length === 0 && (
						<AppText className="text-sylla-muted">
							No dates identified. You can add events in Calendar after saving.
						</AppText>
					)}
					{draft.dates.map((item) => {
						const timeMinutes = clockToMinutes(item.time);
						const change = (values: Partial<typeof item>) =>
							update(
								'dates',
								draft.dates.map((row) =>
									row.id === item.id
										? {
												...row,
												confirmed: row.needsReview ? false : row.confirmed,
												...values,
												...('date' in values &&
												values.date &&
												isoToDate(values.date)
													? { reviewReason: undefined }
													: {}),
											}
										: row,
								),
							);
						return (
							<View
								key={`${item.id}:${item.include}:${timeMinutes === null}`}
								className="gap-2 border-t border-sylla-border pt-3"
							>
								<Check
									label={`Include ${item.title || 'date'} in Calendar`}
									checked={item.include}
									onPress={() => change({ include: !item.include })}
								/>
								<SourceNote source={item.source} reason={item.reviewReason} />
								{item.include && (
									<>
										<TextField
											label="Event title (required if included)"
											value={item.title}
											onChangeText={(title) => change({ title })}
										/>
										<DateField
											label="Date"
											value={isoToDate(item.date)}
											onChange={(date) => change({ date: toIsoDate(date) })}
										/>
										{timeMinutes === null ? (
											<Pressable
												accessibilityRole="button"
												accessibilityLabel={`Add time for ${item.title || 'date'}`}
												onPress={() =>
													change({ time: minutesToClock(DEFAULT_TIME) })
												}
												className="min-h-11 self-start justify-center"
											>
												<AppText
													variant="label"
													className="text-sylla-blue"
												>
													Add time
												</AppText>
											</Pressable>
										) : (
											<View className="gap-1">
												<TimeField
													label="Time"
													minutes={timeMinutes}
													onChange={(minutes) =>
														change({ time: minutesToClock(minutes) })
													}
												/>
												<Pressable
													accessibilityRole="button"
													accessibilityLabel={`Clear time for ${item.title || 'date'}`}
													onPress={() => change({ time: '' })}
													hitSlop={8}
													className="self-start"
												>
													<AppText
														variant="action"
														className="text-sylla-blue"
													>
														Clear time
													</AppText>
												</Pressable>
											</View>
										)}
									</>
								)}
							</View>
						);
					})}
				</AppCard>
				<AppCard>
					<AppText variant="heading">Materials · Optional</AppText>
					{draft.materials.length === 0 && (
						<AppText className="text-sylla-muted">
							No materials identified. Check the original syllabus for required
							resources.
						</AppText>
					)}
					{draft.materials.map((item) => {
						const change = (values: Partial<typeof item>) =>
							update(
								'materials',
								draft.materials.map((row) =>
									row.id === item.id
										? {
												...row,
												confirmed: row.needsReview ? false : row.confirmed,
												...values,
											}
										: row,
								),
							);
						return (
							<View
								key={`${item.id}:${item.include}`}
								className="gap-2 border-t border-sylla-border pt-3"
							>
								<Check
									label={`Include ${item.title || 'material'}`}
									checked={item.include}
									onPress={() => change({ include: !item.include })}
								/>
								<SourceNote source={item.source} reason={item.reviewReason} />
								{item.include && (
									<>
										<TextField
											label="Material title (required if included)"
											value={item.title}
											onChangeText={(title) => change({ title })}
										/>
										<TextField
											label="Details"
											value={item.details}
											onChangeText={(details) => change({ details })}
										/>
									</>
								)}
							</View>
						);
					})}
				</AppCard>
			</View>
			<AppText>
				{dateCount} dates, {materialCount} materials, and {draft.grading.categories.length}{' '}
				grading categories will be saved with this course.
			</AppText>
			{error && (
				<AppText accessibilityRole="alert" className="text-sylla-brown">
					{error}
				</AppText>
			)}
			<AppButton
				label={saving ? 'Saving course…' : 'Confirm and add course'}
				disabled={saving}
				onPress={async () => {
					if (
						await save({
							...draft,
							...(!includeDetails
								? {
										credits: '',
										days: '',
										startTime: null,
										endTime: null,
										location: '',
									}
								: {}),
							...(!includeProfessor
								? {
										professorName: '',
										professorEmail: '',
										officeDays: '',
										officeStart: null,
										officeEnd: null,
										officeLocation: '',
									}
								: {}),
						})
					) {
						clear();
						router.replace('/courses');
					}
				}}
			/>
		</View>
	);
}
