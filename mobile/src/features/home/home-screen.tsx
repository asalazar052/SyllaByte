import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { TabHeader } from '@/components/ui/tab-header';
import { useCurrentSemesterCourses, useHasUnreadNotifications, useSettings } from '@/db/hooks';
import { upcomingDatesQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { eventTypeInfo } from '@/domain/event-types';
import { ImportantDatesList } from '@/features/courses';
import { useNow } from '@/hooks/use-now';
import { useTutorialActive } from '@/hooks/use-tutorial';
import { addDays, toIsoDate } from '@/lib/dates';
import { greetingTitle } from '@/lib/greeting';

import { SemesterOverview } from './semester-overview';
import { semesterProgress } from './semester-progress';
import { SyllabusProgressCard } from './syllabus-progress-card';

// How many days ahead, counting from today, "Coming up" reaches.
const COMING_UP_DAYS = 30;

export function HomeScreen() {
	const now = useNow();
	const today = toIsoDate(now);
	const settings = useSettings();
	const hasUnread = useHasUnreadNotifications();
	const { semester, courses } = useCurrentSemesterCourses();
	// The semester card's emblem borrows the icon and colors of one of its courses, picked when the screen opens.
	const [emblemPick] = useState(Math.random);
	const emblemCourse =
		courses.length > 0 ? courses[Math.floor(emblemPick * courses.length)] : null;
	// A new install has no semester yet, so the first-time tour shows a sample card to tap.
	const showSample = useTutorialActive() && !semester;
	const progress = semester ? semesterProgress(semester, today) : null;
	const weekEnd = progress?.week?.end;
	const comingUpEnd = addDays(today, COMING_UP_DAYS);
	const { data: upcoming } = useQuery(upcomingDatesQuery(today, comingUpEnd), [
		today,
		comingUpEnd,
	]);

	// The week is part of the 30 days "Coming up" already loads, so it needs no query of its own.
	const dueThisWeek = weekEnd
		? upcoming.filter(({ item }) => item.date <= weekEnd && eventTypeInfo[item.type].deadline)
				.length
		: 0;
	const name = settings?.preferredName || settings?.fullName;

	return (
		<Screen>
			<TabHeader
				eyebrow="SYLLABYTE / YOUR SEMESTER"
				title={greetingTitle(now.getHours(), name)}
				action={{
					icon: 'bell',
					label: hasUnread
						? 'Notifications, you have unread notifications'
						: 'Notifications',
					badge: hasUnread,
					onPress: () => router.push('/home/notifications'),
				}}
			/>

			{semester && progress && (
				<SemesterOverview
					name={semester.name}
					summary={progress.summary}
					courseCount={courses.length}
					dueThisWeek={dueThisWeek}
					emblem={
						emblemCourse
							? {
									icon: emblemCourse.icon,
									background: emblemCourse.iconBackground,
									color: emblemCourse.accentColor,
								}
							: undefined
					}
				/>
			)}

			{showSample && (
				<SemesterOverview
					name="Sample semester"
					summary="Week 4 of 16  ·  Sep 21–27"
					courseCount={4}
					dueThisWeek={3}
				/>
			)}

			<SyllabusProgressCard />

			<View className="gap-3">
				<View className="flex-row items-center justify-between gap-3">
					<AppText variant="section" accessibilityRole="header">
						Coming up
					</AppText>
					<Pressable
						accessibilityRole="link"
						onPress={() => router.navigate('/calendar')}
						hitSlop={12}
						className="active:opacity-70"
					>
						<AppText variant="action" className="text-sylla-blue">
							View calendar →
						</AppText>
					</Pressable>
				</View>
				<ImportantDatesList
					dates={upcoming}
					linkToCalendar
					emptyMessage="Nothing in the next 30 days. Add an item to the calendar or upload a syllabus."
				/>
			</View>
		</Screen>
	);
}
