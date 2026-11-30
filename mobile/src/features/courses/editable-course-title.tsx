import { TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { SyllaColors } from '@/constants/theme';
import { updateCourseTitle } from '@/domain/commands';

import { useAutosavedText } from './use-autosaved-text';

// A course's title as a text box, shown where the title was. It saves as it is changed, and when the box loses
// focus or return is pressed it hands back to the plain title through `onDone`.
export function EditableCourseTitle({
	courseId,
	title,
	onDone,
}: {
	courseId: number;
	title: string;
	onDone: () => void;
}) {
	const { value, setValue, error } = useAutosavedText({
		initial: title,
		blank: 'Enter a course title.',
		save: (text) => {
			try {
				updateCourseTitle(courseId, text);
				return undefined;
			} catch {
				return 'Couldn’t save this title. Please try again.';
			}
		},
	});
	return (
		<View className="gap-1.5">
			<TextInput
				accessibilityLabel="Course title"
				value={value}
				onChangeText={setValue}
				onBlur={onDone}
				autoFocus
				maxLength={200}
				returnKeyType="done"
				onSubmitEditing={onDone}
				placeholderTextColor={SyllaColors.muted}
				className="border-b-2 border-sylla-blue py-1 font-inter text-3xl text-sylla-navy"
			/>
			{error && (
				<AppText variant="caption" accessibilityRole="alert" className="text-sylla-danger">
					{error}
				</AppText>
			)}
		</View>
	);
}
