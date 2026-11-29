import { useState } from 'react';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { TextField } from '@/components/ui/text-field';
import { type CourseDetail } from '@/db/queries';
import { updateCourseTitle } from '@/domain/commands';

import { EditableCourseIcon } from './editable-course-icon';

export function CourseHeader({ course }: { course: CourseDetail | undefined }) {
	const [editingTitle, setEditingTitle] = useState(false);
	const [title, setTitle] = useState('');
	const [error, setError] = useState<string>();
	function saveTitle() {
		if (!course) return;
		if (!title.trim()) {
			setError('Enter a course title.');
			return;
		}
		try {
			updateCourseTitle(course.id, title);
			setEditingTitle(false);
		} catch {
			setError('Couldn’t save this title. Please try again.');
		}
	}
	return (
		<View className="gap-4">
			<PageHeader
				parent={course ? `COURSES / ${course.code}` : 'COURSES'}
				backLabel="Back to courses"
				onBack={() => goBackOr('/courses')}
				title={course?.title}
				onTitlePress={
					course
						? () => {
								setTitle(course.title);
								setError(undefined);
								setEditingTitle(true);
							}
						: undefined
				}
				accessory={
					course && (
						<EditableCourseIcon
							courseId={course.id}
							icon={course.icon}
							background={course.iconBackground}
						/>
					)
				}
			/>
			{course && editingTitle && (
				<AppCard>
					<TextField
						label="Course title"
						value={title}
						onChangeText={setTitle}
						autoFocus
						maxLength={200}
						returnKeyType="done"
						onSubmitEditing={saveTitle}
					/>
					{error && (
						<AppText accessibilityRole="alert" className="text-sylla-danger">
							{error}
						</AppText>
					)}
					<AppButton label="Save title" onPress={saveTitle} />
					<AppButton
						label="Cancel"
						variant="tertiary"
						onPress={() => setEditingTitle(false)}
					/>
				</AppCard>
			)}
		</View>
	);
}
