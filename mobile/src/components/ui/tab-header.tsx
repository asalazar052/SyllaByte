import { Pressable, View } from 'react-native';

import { useTutorialTarget } from '@/hooks/use-tutorial';

import { AppIcon, type AppIconName } from './app-icon';
import { AppText } from './app-text';

type HeaderAction = {
	icon: AppIconName;
	label: string;
	onPress?: () => void;
	// For a button that opens something, such as search, whether it is open.
	expanded?: boolean;
	// Shows a small dot on the icon, for something waiting that hasn't been looked at.
	badge?: boolean;
	// Greys the button out and ignores presses.
	disabled?: boolean;
	// Lets the first-time tour point at the button.
	tutorialId?: string;
};

function ActionButton({ action }: { action: HeaderAction }) {
	const target = useTutorialTarget(action.tutorialId);
	return (
		<Pressable
			ref={target}
			accessibilityRole="button"
			accessibilityLabel={action.label}
			accessibilityState={{ disabled: action.disabled }}
			aria-expanded={action.expanded}
			disabled={action.disabled}
			onPress={action.onPress}
			hitSlop={12}
			className={`h-5 w-6 items-center justify-center active:opacity-70 ${action.disabled ? 'opacity-40' : ''}`}
		>
			<AppIcon name={action.icon} size={21} />
			{action.badge && (
				<View className="absolute right-0 top-0 size-2 rounded-full border border-sylla-background bg-sylla-blue" />
			)}
		</Pressable>
	);
}

// The top of a tab's screen: a small label with one icon button at its right, and usually a large title under it.
export function TabHeader({
	eyebrow,
	title,
	action,
}: {
	eyebrow: string;
	title?: string;
	action?: HeaderAction;
}) {
	const row = (
		<View className="min-h-5 flex-row items-center justify-between">
			<AppText
				variant="eyebrow"
				accessibilityRole={title ? undefined : 'header'}
				className="text-sylla-blue"
			>
				{eyebrow}
			</AppText>
			{action && <ActionButton action={action} />}
		</View>
	);
	if (!title) return row;
	return (
		<View className="gap-4">
			{row}
			<AppText variant="title" accessibilityRole="header">
				{title}
			</AppText>
		</View>
	);
}
