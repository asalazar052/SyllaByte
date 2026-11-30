import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ChoiceGrid, ChoiceTile } from '@/components/ui/choice-grid';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { Screen } from '@/components/ui/screen';
import { type CourseDetail, courseQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { updateCourseAppearance } from '@/domain/commands';
import { COURSE_COLOR_OPTIONS, COURSE_ICON_OPTIONS } from '@/domain/course-appearance';

import { CourseCodeField } from './course-code-field';
import { CourseIcon } from './course-icon';
import { EditableCourseTitle } from './editable-course-title';

const ICON_COLUMNS = 6;
const COLOR_COLUMNS = 4;

// Where a course's title, code, icon and color are changed. The top is laid out as it is on the course page, and every
// change is saved straight away: a tap on an icon or color, and the title as it is typed.
export function CourseAppearanceScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const courseId = Number.isInteger(Number(id)) ? Number(id) : 0;
	const { data: course, updatedAt } = useQuery(courseQuery(courseId), [courseId]);
	const [editingTitle, setEditingTitle] = useState(false);
	const back = () => goBackOr(`/courses/${courseId}`);
	return (
		<Screen>
			<PageHeader
				parent={course ? `COURSES / ${course.code}` : 'COURSES'}
				backLabel="Back to course"
				onBack={back}
				title={course?.title}
				onTitlePress={course ? () => setEditingTitle(true) : undefined}
				titleSlot={
					course && editingTitle ? (
						<EditableCourseTitle
							courseId={course.id}
							title={course.title}
							onDone={() => setEditingTitle(false)}
						/>
					) : undefined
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
				description="Tap the title to rename the course. Changes are saved as you make them."
			/>
			{updatedAt === undefined ? null : !course ? (
				<AppCard>
					<AppText variant="heading">Course not found</AppText>
					<AppText>This course could not be found. It may have been deleted.</AppText>
				</AppCard>
			) : (
				<AppearanceForm course={course} />
			)}
		</Screen>
	);
}

// Each tap is saved straight away, and the course it reads back from drives the selection.
function AppearanceForm({ course }: { course: CourseDetail }) {
	const icon = course.icon;
	const background = course.iconBackground;
	const accent = course.accentColor;

	return (
		<>
			<CourseCodeField courseId={course.id} code={course.code} />
			<View className="gap-3">
				<AppText variant="eyebrow" className="text-sylla-blue">
					ICON
				</AppText>
				<ChoiceGrid
					columns={ICON_COLUMNS}
					items={COURSE_ICON_OPTIONS}
					label="Course symbol"
				>
					{(option) => (
						<ChoiceTile
							label={`${option.label} symbol`}
							selected={option.name === icon}
							onPress={() => updateCourseAppearance(course.id, { icon: option.name })}
							fill={background}
						>
							<AppIcon name={option.name} size={24} tintColor={accent} />
						</ChoiceTile>
					)}
				</ChoiceGrid>
			</View>
			<View className="gap-3">
				<AppText variant="eyebrow" className="text-sylla-blue">
					COLOR
				</AppText>
				<ChoiceGrid
					columns={COLOR_COLUMNS}
					items={COURSE_COLOR_OPTIONS}
					label="Course color"
				>
					{(option) => (
						<ChoiceTile
							label={`${option.label} color`}
							selected={option.background === background}
							// The color's darker partner becomes the course's color on the calendar.
							onPress={() =>
								updateCourseAppearance(course.id, { color: option.name })
							}
							fill={option.background}
						>
							<View
								className="size-7 rounded-full"
								style={{ backgroundColor: option.accent }}
							/>
						</ChoiceTile>
					)}
				</ChoiceGrid>
			</View>
		</>
	);
}
