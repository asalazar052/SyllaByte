import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { TabHeader } from '@/components/ui/tab-header';
import { useSemesterCourses } from '@/db/hooks';
import { filterCourses, semestersQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { useSyllabusPicker } from '@/features/upload';
import { useSearch } from '@/hooks/use-search';
import { plural } from '@/lib/plural';

import { CourseCard } from './course-card';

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
	const semester = semesters.find((item) => item.id === selectedSemesterId) ?? semesters[0];
	const courses = useSemesterCourses(semester?.id);
	const search = useSearch();
	const [reviewOnly, setReviewOnly] = useState(false);
	const reviewCourses = courses.filter((course) => course.reviewFields.length > 0);
	const reviewCount = reviewCourses.reduce(
		(count, course) => count + course.reviewFields.length,
		0,
	);
	const visible = filterCourses(courses, search.query, reviewOnly && reviewCount > 0);
	const credits = courses.reduce((total, course) => total + (course.credits ?? 0), 0);
	const filtered = (reviewOnly && reviewCount > 0) || search.query.trim().length > 0;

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

			{reviewCount > 0 && (
				<Pressable
					accessibilityRole="button"
					accessibilityLabel={`Review ${reviewCount} details in ${reviewCourses.length} courses`}
					aria-pressed={reviewOnly}
					onPress={() => setReviewOnly((value) => !value)}
					className="flex-row items-center gap-3 rounded-2xl bg-sylla-peach p-4 active:opacity-75"
				>
					<AppIcon name="scan" size={22} />
					<View className="flex-1 gap-1.5">
						<AppText variant="label">{reviewCount} details could use your eyes</AppText>
						<AppText variant="caption" className="text-sylla-brown">
							Check highlighted fields in {reviewCourses.length} courses.
						</AppText>
					</View>
					<AppIcon name="arrow" size={18} />
				</Pressable>
			)}

			<View className="gap-3">
				{semesters.length > 1 && (
					<View className="flex-row flex-wrap gap-2">
						{semesters.map((item) => (
							<Pressable
								key={item.id}
								accessibilityRole="button"
								accessibilityState={{ selected: semester?.id === item.id }}
								onPress={() => setSelectedSemesterId(item.id)}
								className={
									semester?.id === item.id
										? 'min-h-11 justify-center rounded-small bg-sylla-paleBlue px-3'
										: 'min-h-11 justify-center rounded-small border border-sylla-border px-3'
								}
							>
								<AppText variant="action">{item.name}</AppText>
							</Pressable>
						))}
					</View>
				)}
				<View className="flex-row flex-wrap items-center justify-between gap-2">
					<AppText variant="section" accessibilityRole="header">
						{semester?.name}
					</AppText>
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
							{reviewOnly ? 'Needs review · ' : ''}
							{plural(visible.length, 'course')} shown
						</AppText>
						<Pressable
							accessibilityRole="button"
							onPress={() => {
								setReviewOnly(false);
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
						<AppText variant="heading">No courses found</AppText>
						<AppText className="text-sylla-muted">
							Try another course code or title, or clear your filters.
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
				label={picking ? 'Opening files…' : 'Upload a syllabus'}
				icon="plus"
				disabled={picking || processing || saving}
				onPress={async () => {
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
