import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';

export function ProfessorContact({ name, email }: { name: string | null; email: string | null }) {
	const address = email?.trim();
	return (
		<View className="gap-1">
			{name && <AppText variant="label">{name}</AppText>}
			{address && (
				<AppText
					variant="caption"
					selectable
					accessibilityHint="Touch and hold to copy the email address"
					className="text-sylla-blue"
				>
					{address}
				</AppText>
			)}
			{!name && !address && (
				<AppText variant="label" className="text-sylla-muted">
					Add professor details
				</AppText>
			)}
		</View>
	);
}
