import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { SyllaColors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

// Goes back one screen. When the screen was opened directly, with nothing behind it, goes to `fallback`.
export function goBackOr(fallback: Href) {
	if (router.canGoBack()) router.back();
	else router.replace(fallback);
}

// The back link, title and description at the top of a screen opened from another one.
export function PageHeader({
	parent,
	backLabel,
	onBack,
	title,
	description,
	accessory,
	onTitlePress,
	titleSlot,
	menu,
}: {
	// The breadcrumb beside the chevron, which is also the back link, such as 'CALENDAR' or 'COURSES / CS 101'.
	parent: string;
	// What a screen reader announces for the back link.
	backLabel: string;
	onBack: () => void;
	// Left out while the screen is still loading what it would be titled with.
	title?: string;
	// Makes the title a button that shows a pencil beside it, for a title that can be edited.
	onTitlePress?: () => void;
	// Shown in place of the title, such as the text box a title is edited in.
	titleSlot?: ReactNode;
	description?: string;
	// Shown beside the title, such as a course's icon.
	accessory?: ReactNode;
	// Shown at the right end of the back link's row, such as an `ActionMenu`.
	menu?: ReactNode;
}) {
	return (
		<View className="gap-4">
			<View className="min-h-5 flex-row items-center justify-between gap-3">
				<Pressable
					accessibilityRole="button"
					accessibilityLabel={backLabel}
					onPress={onBack}
					hitSlop={12}
					className="min-w-0 shrink flex-row items-center gap-1.5 active:opacity-70"
				>
					<AppIcon name="chevronLeft" size={17} tintColor={SyllaColors.blue} />
					<AppText variant="eyebrow" className="shrink text-sylla-blue" numberOfLines={1}>
						{parent}
					</AppText>
				</Pressable>
				{menu}
			</View>
			{(title || accessory) && (
				<View className="flex-row items-center justify-between gap-4">
					{titleSlot ? (
						<View className="min-w-0 flex-1">{titleSlot}</View>
					) : onTitlePress ? (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={`Edit title: ${title}`}
							onPress={onTitlePress}
							className="min-h-11 min-w-0 flex-1 flex-row items-center gap-2.5 active:opacity-70"
						>
							<AppText variant="title" className="shrink">
								{title}
							</AppText>
							<AppIcon name="pencil" size={17} tintColor={SyllaColors.blue} />
						</Pressable>
					) : (
						<AppText
							variant="title"
							accessibilityRole="header"
							className="min-w-0 flex-1"
						>
							{title}
						</AppText>
					)}
					{accessory}
				</View>
			)}
			{description && (
				<AppText variant="caption" className="text-sylla-muted">
					{description}
				</AppText>
			)}
		</View>
	);
}
