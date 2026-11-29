import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { Pressable, View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { semesterCoursesQuery, semestersQuery } from '@/db/queries';
import { CourseIcon } from '@/features/courses/course-icon';
import { type CourseAppearance, courseSymbols, emptyAppearance } from '@/lib/course-appearance';
import { courseColorOptions, resolveCourseAppearance } from '@/lib/course-palette';

export function CourseAppearancePicker({
	code,
	title,
	semesterName,
	value = emptyAppearance(),
	onChange,
	disabled = false,
	currentAppearance,
}: {
	code: string;
	title: string;
	semesterName: string;
	value: CourseAppearance;
	onChange: (value: CourseAppearance) => void;
	disabled?: boolean;
	currentAppearance?: { icon: AppIconName; accentColor: string; iconBackground: string };
}) {
	const { data: semesters } = useLiveQuery(semestersQuery());
	const semester = semesters.find(
		(s) => s.name.toLowerCase() === semesterName.trim().toLowerCase(),
	);
	const { data: courses } = useLiveQuery(semesterCoursesQuery(semester?.id ?? 0), [semester?.id]);
	const suggested = resolveCourseAppearance(code, title, value, courses);
	const appearance = currentAppearance
		? {
				icon: value.icon ?? currentAppearance.icon,
				accentColor:
					value.color === null ? currentAppearance.accentColor : suggested.accentColor,
				iconBackground:
					value.color === null
						? currentAppearance.iconBackground
						: suggested.iconBackground,
			}
		: suggested;
	return (
		<AppCard>
			<AppText variant="heading">
				{currentAppearance ? 'Symbol and color' : 'Symbol and color · Optional'}
			</AppText>
			<AppText variant="caption" className="text-sylla-muted">
				{currentAppearance
					? 'Choose a new symbol or color for this course.'
					: 'We picked a starting look. Choose any symbol and color that feel right for this course.'}
			</AppText>
			<View className="flex-row items-center gap-3 rounded-small bg-sylla-background p-3">
				<CourseIcon
					icon={appearance.icon}
					background={appearance.iconBackground}
					color={appearance.accentColor}
					width={52}
					height={52}
				/>
				<View className="min-w-0 flex-1 gap-1">
					<AppText variant="code" style={{ color: appearance.accentColor }}>
						{code || 'NEW COURSE'}
					</AppText>
					<AppText variant="label">{title || 'Your new course'}</AppText>
				</View>
			</View>
			<AppText variant="label">Symbol</AppText>
			<View
				accessibilityRole="radiogroup"
				accessibilityLabel="Course symbol"
				className="flex-row flex-wrap gap-2"
			>
				{courseSymbols.map((symbol) => (
					<Pressable
						key={symbol.value}
						accessibilityRole="radio"
						accessibilityLabel={`${symbol.label} symbol`}
						accessibilityState={{ checked: appearance.icon === symbol.value, disabled }}
						disabled={disabled}
						onPress={() => onChange({ ...value, icon: symbol.value })}
						className="min-h-[72px] min-w-11 w-[22%] items-center justify-center gap-2 rounded-small border-2 px-1 py-2"
						style={{
							borderColor:
								appearance.icon === symbol.value
									? appearance.accentColor
									: 'transparent',
							backgroundColor:
								appearance.icon === symbol.value
									? appearance.iconBackground
									: undefined,
						}}
					>
						<AppIcon name={symbol.value} size={23} tintColor={appearance.accentColor} />
						<AppText variant="caption" className="text-center text-[11px]">
							{symbol.label}
						</AppText>
					</Pressable>
				))}
			</View>
			<AppText variant="label">Color</AppText>
			<View
				accessibilityRole="radiogroup"
				accessibilityLabel="Course color"
				className="flex-row flex-wrap gap-2"
			>
				{courseColorOptions.map((color) => (
					<Pressable
						key={color.value}
						accessibilityRole="radio"
						accessibilityLabel={`${color.label} color`}
						accessibilityState={{
							checked: appearance.accentColor === color.accentColor,
							disabled,
						}}
						disabled={disabled}
						onPress={() => onChange({ ...value, color: color.value })}
						className="min-h-[72px] min-w-11 w-[22%] items-center justify-center gap-1 rounded-small border-2 px-1 py-2"
						style={{
							borderColor:
								appearance.accentColor === color.accentColor
									? color.accentColor
									: 'transparent',
						}}
					>
						<View
							className="h-8 w-8 items-center justify-center rounded-full"
							style={{ backgroundColor: color.accentColor }}
						>
							<AppText className="text-white">
								{appearance.accentColor === color.accentColor ? '✓' : ''}
							</AppText>
						</View>
						<AppText variant="caption" className="text-[11px]">
							{color.label}
						</AppText>
					</Pressable>
				))}
			</View>
			<AppText variant="caption" className="text-sylla-muted">
				Your materials and calendar markers will use this color too.
			</AppText>
			{!currentAppearance && (value.icon !== null || value.color !== null) && (
				<Pressable
					accessibilityRole="button"
					disabled={disabled}
					onPress={() => onChange(emptyAppearance())}
					className="min-h-11 justify-center self-start px-1"
				>
					<AppText variant="action" className="text-sylla-blue">
						Use suggested look
					</AppText>
				</Pressable>
			)}
		</AppCard>
	);
}
