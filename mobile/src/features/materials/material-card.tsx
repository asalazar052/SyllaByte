import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { cardClassName } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { type Course } from '@/db/queries';
import { courseColor, lighten } from '@/lib/colors';

import { BookCover } from './book-cover';
import { materialKind, materialUrl } from './material-kind';

// One saved material, with a cover in the color of its course. `onPress` is left out where the card is
// already on the course's own page, so there is nowhere further to go.
export function MaterialCard({
	title,
	details,
	course,
	onPress,
}: {
	title: string;
	details: string | null;
	course: Pick<Course, 'code' | 'title' | 'accentColor' | 'isSample'>;
	onPress?: () => void;
}) {
	const [opening, setOpening] = useState(false);
	const [error, setError] = useState<string>();
	const resource = { title, details };
	const url = materialUrl(resource);
	if (materialKind(resource) === 'online') {
		const color = courseColor(course);
		return (
			<View className={`${cardClassName} gap-2 p-3.5`}>
				<View className="flex-row items-center gap-3">
					<View
						className="h-10 w-10 items-center justify-center rounded-small"
						style={{ backgroundColor: lighten(color, 0.9) }}
					>
						<AppIcon name="globe" size={21} tintColor={color} />
					</View>
					<View className="min-w-0 flex-1 gap-1">
						<AppText variant="label">{title}</AppText>
						<AppText variant="caption" className="text-sylla-muted">
							{course.code} · Online resource
						</AppText>
					</View>
				</View>
				{details && (
					<AppText variant="caption" className="text-sylla-muted" numberOfLines={3}>
						{details}
					</AppText>
				)}
				<View className="flex-row flex-wrap items-center justify-between gap-2">
					{url ? (
						<Pressable
							accessibilityRole="link"
							accessibilityLabel={`Open ${title}`}
							accessibilityState={{ disabled: opening }}
							disabled={opening}
							onPress={async () => {
								setOpening(true);
								setError(undefined);
								try {
									await openBrowserAsync(url);
								} catch {
									setError(
										'Could not open this resource. Check the link in your syllabus.',
									);
								} finally {
									setOpening(false);
								}
							}}
							className="min-h-11 flex-row items-center gap-2 px-1"
						>
							<AppText variant="action" style={{ color }}>
								{opening ? 'Opening…' : 'Open resource'}
							</AppText>
							<AppIcon name="external-link" size={14} tintColor={color} />
						</Pressable>
					) : (
						<AppText variant="caption" className="text-sylla-muted">
							No website link listed
						</AppText>
					)}
					{onPress && (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={`View course ${course.code}`}
							onPress={onPress}
							className="min-h-11 justify-center px-1"
						>
							<AppText variant="action" className="text-sylla-blue">
								View course
							</AppText>
						</Pressable>
					)}
				</View>
				{course.isSample && (
					<AppText variant="caption" className="text-sylla-brown">
						Sample data
					</AppText>
				)}
				{error && (
					<AppText
						accessibilityRole="alert"
						variant="caption"
						className="text-sylla-brown"
					>
						{error}
					</AppText>
				)}
			</View>
		);
	}
	const content = (
		<>
			<BookCover title={course.title} color={courseColor(course)} />
			<View className="min-w-0 flex-1 gap-[5px]">
				<AppText className="font-inter-semibold text-[9px] text-sylla-blue">
					{course.code}
				</AppText>
				<AppText className="font-inter-semibold text-xs" numberOfLines={2}>
					{title}
				</AppText>
				{details && (
					<AppText className="text-[10px] text-sylla-muted" numberOfLines={2}>
						{details}
					</AppText>
				)}
				{course.isSample && (
					<AppText className="text-[10px] text-sylla-brown">Sample data</AppText>
				)}
			</View>
			{onPress && <AppIcon name="chevron" size={15} />}
		</>
	);
	const className = `${cardClassName} flex-row items-center gap-[13px] p-[13px]`;
	return onPress ? (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`${title}, ${course.code}`}
			onPress={onPress}
			className={`${className} active:opacity-70`}
		>
			{content}
		</Pressable>
	) : (
		<View accessible accessibilityLabel={`${title}, ${course.code}`} className={className}>
			{content}
		</View>
	);
}
