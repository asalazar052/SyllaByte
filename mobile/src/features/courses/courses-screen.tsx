import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { TabHeader } from '@/components/ui/tab-header';
import { useSemesterCourses } from '@/db/hooks';
import { filterCourses, semestersQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { useSyllabusPicker } from '@/features/upload';
import { useSearch } from '@/hooks/use-search';
import { useTutorialTap, useTutorialTarget } from '@/hooks/use-tutorial';
import { plural } from '@/lib/plural';

import { CourseCard } from './course-card';
import { SemesterSwitcher } from './semester-switcher';

export function CoursesScreen() {
	const {
		error: uploadError,
		picking,
		pick,
		file,
		extraction,
		processing,
		savedCourseId,
		saving,
	} = useSyllabusPicker();
	const { data: semesters } = useQuery(semestersQuery());
	const [selectedSemesterId, setSelectedSemesterId] = useState<number | null>(null);
	// A link from elsewhere (such as the settings list of semesters) can ask for a particular semester, and wins
	// over the last pick. It is cleared once the person picks for themselves, so following the same link again
	// still switches.
	const { semester: requestedSemester } = useLocalSearchParams<{ semester?: string }>();
	const requestedId = requestedSemester ? Number(requestedSemester) : null;
	const shownSemesterId = requestedId ?? selectedSemesterId;
	const semester = semesters.find((item) => item.id === shownSemesterId) ?? semesters[0];
	const courses = useSemesterCourses(semester?.id);
	const search = useSearch();
	// The first-time tour points at the course count and at the upload button, and ends when that is tapped.
	const summaryTarget = useTutorialTarget('courses-summary');
	const uploadTarget = useTutorialTarget('courses-upload');
	const uploadTutorialTap = useTutorialTap('courses-upload');
	const visible = filterCourses(courses, search.query);
	const credits = courses.reduce((total, course) => total + (course.credits ?? 0), 0);
	const filtered = search.query.trim().length > 0;

	return (
		<Screen>
			<TabHeader
				eyebrow={`${(semester?.name ?? '').toUpperCase()} / COURSES`}
				title="Your semester, in focus."
				action={{
					icon: 'search',
					label: search.open ? 'Close search' : 'Search courses',
					expanded: search.open,
					onPress: search.toggle,
				}}
			/>

			<SearchBar
				search={search}
				placeholder="Search by course or title"
				label="Search by course code or title"
			/>

			<View className="gap-3">
				<View
					ref={summaryTarget}
					className="flex-row flex-wrap items-center justify-between gap-2"
				>
					<SemesterSwitcher
						semesters={semesters}
						selectedId={semester?.id}
						onSelect={(id) => {
							setSelectedSemesterId(id);
							if (requestedSemester) router.setParams({ semester: undefined });
						}}
					/>
					<AppText variant="action" className="text-sylla-blue">
						{courses.length} courses · {credits} credits
					</AppText>
				</View>
				{filtered && (
					<View className="flex-row items-center gap-2">
						<AppText
							variant="caption"
							className="flex-1 text-sylla-brown"
							accessibilityLiveRegion="polite"
						>
							{plural(visible.length, 'course')} shown
						</AppText>
						<Pressable
							accessibilityRole="button"
							onPress={() => {
								search.setQuery('');
							}}
							className="min-h-11 justify-center px-2"
						>
							<AppText variant="action" className="text-sylla-blue">
								Show all courses
							</AppText>
						</Pressable>
					</View>
				)}
				{visible.map((course) => (
					<CourseCard key={course.id} course={course} />
				))}
				{visible.length === 0 && (
					<AppCard>
						<AppText variant="heading">
							{courses.length === 0 ? 'No courses yet' : 'No courses found'}
						</AppText>
						<AppText className="text-sylla-muted">
							{courses.length === 0
								? 'Upload a syllabus to add your first course.'
								: 'Try another course code or title, or clear your search.'}
						</AppText>
					</AppCard>
				)}
			</View>
			{extraction.phase !== 'idle' && file && !savedCourseId && (
				<AppCard>
					<AppText variant="heading">
						{processing ? 'Syllabus processing' : 'Extraction ready'}
					</AppText>
					<AppText className="text-sylla-muted">{file.name}</AppText>
					<AppText variant="caption" className="text-sylla-brown">
						Ready for your review
					</AppText>
					<AppButton
						label={processing ? 'View progress' : 'View extracted details'}
						onPress={() => router.push('/upload')}
					/>
				</AppCard>
			)}
			<AppButton
				ref={uploadTarget}
				label={picking ? 'Opening files…' : 'Upload a syllabus'}
				icon="plus"
				disabled={picking || processing || saving}
				onPress={async () => {
					uploadTutorialTap();
					if (await pick()) router.push('/upload');
				}}
			/>
			{uploadError && (
				<AppText accessibilityRole="alert" className="text-sylla-brown">
					{uploadError}
				</AppText>
			)}
		</Screen>
	);
}
