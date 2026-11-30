import { useLocalSearchParams } from 'expo-router';

import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import {
	courseQuery,
	courseSyllabusQuery,
	savedDatesQuery,
	savedMaterialsQuery,
} from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { CourseGradeCard } from '@/features/grades';
import { MaterialList } from '@/features/materials';

import { CourseHeader } from './course-header';
import { CourseInformation } from './course-information';
import { ImportantDatesList } from './important-dates-list';
import { SyllabusAttachment } from './syllabus-attachment';

export function CourseDetailScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const courseId = Number.isInteger(Number(id)) ? Number(id) : 0;
	const { data: course, updatedAt } = useQuery(courseQuery(courseId), [courseId]);
	const { data: syllabus } = useQuery(courseSyllabusQuery(courseId), [courseId]);
	const { data: dates } = useQuery(savedDatesQuery(courseId), [courseId]);
	const { data: materials } = useQuery(savedMaterialsQuery(courseId), [courseId]);
	// The dates and materials belong to the course, so they stay when its syllabus file is removed.
	const hasResources = dates.length > 0 || materials.length > 0;
	return (
		<Screen>
			<CourseHeader key={courseId} course={course} />
			{updatedAt === undefined ? null : !course ? (
				<AppCard>
					<AppText variant="heading">Course not found</AppText>
					<AppText>This course could not be found. It may have been deleted.</AppText>
				</AppCard>
			) : (
				<>
					<CourseInformation course={course} />
					<CourseGradeCard courseId={course.id} />
					{hasResources && (
						<>
							<AppText variant="section">Important dates</AppText>
							<ImportantDatesList dates={dates} linkToCalendar />
							<AppText variant="section">Materials</AppText>
							<MaterialList materials={materials} />
						</>
					)}
					{syllabus && (
						<SyllabusAttachment
							name={syllabus.filename}
							courseId={course.id}
							uploadedAt={syllabus.uploadedAt}
						/>
					)}
				</>
			)}
		</Screen>
	);
}
