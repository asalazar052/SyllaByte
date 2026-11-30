import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActionMenu } from '@/components/ui/action-menu';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { useSemesterCourses } from '@/db/hooks';
import { type CourseDetail } from '@/db/queries';

import { CourseIcon } from './course-icon';
import { DeleteCourseDialog } from './delete-course-dialog';

// The top of a course's page: the back link, the course's title and icon, and a menu at the top right for
// changing how the course looks or deleting it.
export function CourseHeader({ course }: { course: CourseDetail | undefined }) {
	const [deleting, setDeleting] = useState(false);
	const semesterCourses = useSemesterCourses(course?.semesterId);
	return (
		<View>
			<PageHeader
				parent={course ? `COURSES / ${course.code}` : 'COURSES'}
				backLabel="Back to courses"
				onBack={() => goBackOr('/courses')}
				title={course?.title}
				menu={
					course && (
						<ActionMenu
							label="Course options"
							items={[
								{
									label: 'Edit Course',
									onPress: () =>
										router.push({
											pathname: '/courses/[id]/appearance',
											params: { id: course.id },
										}),
								},
								{
									label: 'Delete Course',
									destructive: true,
									onPress: () => setDeleting(true),
								},
							]}
						/>
					)
				}
				accessory={
					course && (
						<CourseIcon
							icon={course.icon}
							background={course.iconBackground}
							color={course.accentColor}
							width={80}
							height={80}
						/>
					)
				}
			/>
			{course && (
				<DeleteCourseDialog
					id={course.id}
					code={course.code}
					semesterName={course.semester.name}
					isLastInSemester={semesterCourses.length === 1}
					visible={deleting}
					onClose={() => setDeleting(false)}
					onDeleted={() => router.replace('/courses')}
				/>
			)}
		</View>
	);
}
