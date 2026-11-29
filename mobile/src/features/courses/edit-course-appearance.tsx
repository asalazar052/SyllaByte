import { useState } from 'react';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { updateCourseAppearance } from '@/db/course-appearance';
import { type Course } from '@/db/queries';
import { CourseAppearancePicker } from '@/features/upload/course-appearance-picker';
import { type CourseAppearance, emptyAppearance } from '@/lib/course-appearance';

export function EditCourseAppearance({
	course,
	semesterName,
	onClose,
}: {
	course: Course;
	semesterName: string;
	onClose: () => void;
}) {
	const [choice, setChoice] = useState<CourseAppearance>(emptyAppearance);
	const [error, setError] = useState<string>();
	return (
		<View className="gap-3">
			<CourseAppearancePicker
				code={course.code}
				title={course.title}
				semesterName={semesterName}
				value={choice}
				onChange={setChoice}
				currentAppearance={course}
			/>
			{error && (
				<AppText accessibilityRole="alert" className="text-sylla-danger">
					{error}
				</AppText>
			)}
			<AppButton
				label="Save appearance"
				onPress={() => {
					try {
						updateCourseAppearance(course.id, choice);
						onClose();
					} catch {
						setError('Couldn’t save this appearance. Please try again.');
					}
				}}
			/>
			<AppButton label="Cancel" variant="tertiary" onPress={() => onClose()} />
		</View>
	);
}
