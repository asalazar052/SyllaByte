import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { TextField } from '@/components/ui/text-field';
import { updateCourseTitle } from '@/db/mutations';
import { type CourseDetail } from '@/db/queries';

import { CourseIcon } from './course-icon';
import { EditCourseAppearance } from './edit-course-appearance';

export function CourseHeader({ course }: { course: CourseDetail | undefined }) {
	const [editing, setEditing] = useState<'title' | 'appearance' | null>(null);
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
			setEditing(null);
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
								setEditing('title');
							}
						: undefined
				}
				accessory={
					course && (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel="Edit course symbol and color"
							aria-expanded={editing === 'appearance'}
							onPress={() =>
								setEditing(editing === 'appearance' ? null : 'appearance')
							}
							className="active:opacity-70"
						>
							<CourseIcon
								icon={course.icon}
								background={course.iconBackground}
								color={course.accentColor}
								width={80}
								height={80}
							/>
						</Pressable>
					)
				}
			/>
			{course && editing === 'appearance' && (
				<EditCourseAppearance
					course={course}
					semesterName={course.semester.name}
					onClose={() => setEditing(null)}
				/>
			)}
			{course && editing === 'title' && (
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
					<AppButton label="Cancel" variant="tertiary" onPress={() => setEditing(null)} />
				</AppCard>
			)}
		</View>
	);
}
