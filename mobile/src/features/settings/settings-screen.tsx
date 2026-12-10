import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Screen } from '@/components/ui/screen';
import { TabHeader } from '@/components/ui/tab-header';
import { SyllaColors } from '@/constants/theme';
import { useSettings } from '@/db/hooks';
import {
	type CourseCredits,
	courseCreditsQuery,
	type Semester,
	semestersQuery,
} from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { updateSettings } from '@/domain/commands';
import { useTutorialRestart } from '@/hooks/use-tutorial';
import { formatDateRange } from '@/lib/dates';
import { formatLeadTime, formatTime, joinParts } from '@/lib/format';
import { plural } from '@/lib/plural';

import { SettingRow, SettingsGroup } from './setting-row';

// Placeholders until features exist.
const calendarSync = { account: 'No account linked', status: 'Coming Soon' };
const llmExtraction = { status: 'Coming Soon' };

function initials(name: string) {
	return name
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => word.charAt(0).toUpperCase())
		.join('');
}

// 'Aug 31–Dec 18 · 4 courses · 14 credits', or 'No dates set' in place of the dates.
function semesterSummary(semester: Semester, courses: CourseCredits[]) {
	const semesterCourses = courses.filter((course) => course.semesterId === semester.id);
	const credits = semesterCourses.reduce((total, course) => total + (course.credits ?? 0), 0);
	return joinParts(
		formatDateRange(semester.startDate, semester.endDate) || 'No dates set',
		plural(semesterCourses.length, 'course'),
		`${credits} credits`,
	);
}

export function SettingsScreen() {
	const settings = useSettings();
	const { data: semesters } = useQuery(semestersQuery());
	const { data: courses } = useQuery(courseCreditsQuery());
	const restartTutorial = useTutorialRestart();
	const [askingTour, setAskingTour] = useState(false);
	if (!settings) return null;

	return (
		<Screen>
			<TabHeader
				eyebrow="SYLLABYTE / SETTINGS"
				action={{
					icon: 'circleHelp',
					label: 'Help',
					onPress: () => setAskingTour(true),
				}}
			/>
			<ConfirmDialog
				visible={askingTour}
				title="Take the tour again?"
				message="We'll walk you through Home, Calendar, Materials and Courses again."
				confirmLabel="Start tour"
				tone="default"
				onCancel={() => setAskingTour(false)}
				onConfirm={() => {
					setAskingTour(false);
					// The tour begins on Home.
					router.navigate('/home');
					restartTutorial();
				}}
			/>

			<View className="flex-row items-center gap-3">
				<View className="h-14 w-14 items-center justify-center rounded-full bg-sylla-paleBlue">
					{settings.fullName ? (
						<AppText variant="section" className="font-inter-semibold text-sylla-blue">
							{initials(settings.fullName)}
						</AppText>
					) : (
						<AppIcon name="user" size={22} tintColor={SyllaColors.blue} />
					)}
				</View>
				<View className="min-w-0 flex-1 gap-1">
					<AppText
						variant="section"
						className={
							settings.fullName || settings.preferredName
								? 'font-inter-semibold'
								: 'text-sylla-muted'
						}
					>
						{settings.fullName ?? settings.preferredName ?? 'Add your name'}
					</AppText>
					<AppText variant="caption" className="text-sylla-muted">
						{settings.studentId ?? 'Add your ID'}
					</AppText>
				</View>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Edit profile"
					onPress={() => router.push('/settings/edit-profile')}
					hitSlop={12}
					className="active:opacity-70"
				>
					<AppText variant="action" className="text-sylla-blue">
						Edit
					</AppText>
				</Pressable>
			</View>

			{semesters.length > 0 && (
				<SettingsGroup title="YOUR SEMESTERS">
					{semesters.map((semester) => (
						<SettingRow
							key={semester.id}
							icon="graduationCap"
							title={semester.name}
							description={semesterSummary(semester, courses)}
							chevron
							onPress={() =>
								router.push({
									pathname: '/settings/semester/[id]',
									params: { id: semester.id },
								})
							}
						/>
					))}
				</SettingsGroup>
			)}

			<SettingsGroup title="SYLLABUS & OCR">
				<SettingRow
					icon="shieldCheck"
					title="Your data"
					description="Manage files, export or delete data"
					chevron
					onPress={() => router.push('/settings/uploaded-files')}
				/>
				<SettingRow
					icon="scan"
					title="AI extraction"
					description="Allow us to securely extract syllabus data using AI."
					value={llmExtraction.status}
					chevron
				/>
			</SettingsGroup>

			<SettingsGroup title="NOTIFICATIONS">
				<SettingRow
					icon="alarmClock"
					title="Due dates"
					description="Receive a notification when something is due."
					toggle={{
						value: settings.dueNotificationsEnabled,
						onValueChange: (value) =>
							updateSettings({ dueNotificationsEnabled: value }),
					}}
				/>
				<SettingRow
					icon="bell"
					title="Default reminders"
					description={joinParts(
						`${formatLeadTime(settings.reminderDaysAhead)} before`,
						formatTime(settings.reminderTime),
					)}
					toggle={{
						value: settings.defaultRemindersEnabled,
						onValueChange: (value) =>
							updateSettings({ defaultRemindersEnabled: value }),
					}}
					chevron
					onPress={() => router.push('/settings/reminders')}
				/>
			</SettingsGroup>

			<SettingsGroup title="STAY ORGANIZED">
				<SettingRow
					icon="calendarCheck"
					title="Calendar sync"
					description={calendarSync.account}
					value={calendarSync.status}
					chevron
				/>
			</SettingsGroup>

			<View className="flex-row items-start justify-between gap-3">
				<AppText variant="micro" className="min-w-0 flex-1 text-sylla-muted">
					SyllaByte {Constants.expoConfig?.version} · A little less to carry.
				</AppText>
			</View>
		</Screen>
	);
}
