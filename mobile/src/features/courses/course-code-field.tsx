import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { TextField } from '@/components/ui/text-field';
import { COURSE_CODE_MAX_LENGTH, updateCourseCode } from '@/domain/commands';

import { useAutosavedText } from './use-autosaved-text';

// The box a course's code is changed in. It saves as it is typed, and says so if the code is already another
// course's in the same semester.
export function CourseCodeField({ courseId, code }: { courseId: number; code: string }) {
	const { value, setValue, error } = useAutosavedText({
		initial: code,
		blank: 'Enter a course code.',
		save: (text) => {
			try {
				updateCourseCode(courseId, text);
				return undefined;
			} catch (cause) {
				return cause instanceof Error
					? cause.message
					: 'Couldn’t save this code. Please try again.';
			}
		},
	});
	return (
		<View className="gap-1.5">
			<View className="flex-row">
				<TextField
					label="Course code"
					value={value}
					onChangeText={setValue}
					maxLength={COURSE_CODE_MAX_LENGTH}
					autoCapitalize="characters"
					returnKeyType="done"
				/>
			</View>
			{error && (
				<AppText variant="caption" accessibilityRole="alert" className="text-sylla-danger">
					{error}
				</AppText>
			)}
		</View>
	);
}
