import { Pressable, View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { SyllaColors } from '@/constants/theme';
import { semesterCoursesQuery, semestersQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import {
	COURSE_COLOR_OPTIONS,
	COURSE_ICON_OPTIONS,
	type CourseAppearance,
	emptyAppearance,
	resolveCourseAppearance,
} from '@/domain/course-appearance';
import { CourseIcon } from '@/features/courses';

// Where a new course's icon and color are chosen while its details are reviewed. What isn't chosen is picked
// when the course is saved, and shown here the same way so the preview is what will be saved.
export function CourseAppearancePicker({
	code,
	title,
	semesterName,
	value = emptyAppearance(),
	onChange,
	disabled = false,
}: {
	code: string;
	title: string;
	semesterName: string;
	value: CourseAppearance;
	onChange: (value: CourseAppearance) => void;
	disabled?: boolean;
}) {
	const { data: semesters } = useQuery(semestersQuery());
	const semester = semesters.find(
		(s) => s.name.toLowerCase() === semesterName.trim().toLowerCase(),
	);
	const { data: courses } = useQuery(semesterCoursesQuery(semester?.id ?? 0), [semester?.id]);
	const appearance = resolveCourseAppearance(code, title, value, courses);
	return (
		<AppCard>
			<AppText variant="heading">Symbol and color · Optional</AppText>
			<AppText variant="caption" className="text-sylla-muted">
				We picked a starting look. Choose any symbol and color that feel right for this
				course.
			</AppText>
			<View className="flex-row items-center gap-3 rounded-small bg-sylla-background p-3">
				<CourseIcon
					icon={appearance.icon}
					background={appearance.iconBackground}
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
				{COURSE_ICON_OPTIONS.map((symbol) => (
					<Pressable
						key={symbol.name}
						accessibilityRole="radio"
						accessibilityLabel={`${symbol.label} symbol`}
						accessibilityState={{ checked: appearance.icon === symbol.name, disabled }}
						disabled={disabled}
						onPress={() => onChange({ ...value, icon: symbol.name })}
						className={`aspect-square w-[14%] items-center justify-center rounded-small border-2 active:opacity-75 ${appearance.icon === symbol.name ? 'border-sylla-navy' : 'border-sylla-border'}`}
						style={{ backgroundColor: appearance.iconBackground }}
					>
						<AppIcon name={symbol.name} size={22} tintColor={SyllaColors.navy} />
					</Pressable>
				))}
			</View>
			<AppText variant="label">Color</AppText>
			<View
				accessibilityRole="radiogroup"
				accessibilityLabel="Course color"
				className="flex-row flex-wrap gap-2"
			>
				{COURSE_COLOR_OPTIONS.map((color) => (
					<Pressable
						key={color.name}
						accessibilityRole="radio"
						accessibilityLabel={`${color.label} color`}
						accessibilityState={{
							checked: appearance.accentColor === color.accent,
							disabled,
						}}
						disabled={disabled}
						onPress={() => onChange({ ...value, color: color.name })}
						className={`aspect-square w-[21%] rounded-small border-2 active:opacity-75 ${appearance.accentColor === color.accent ? 'border-sylla-navy' : 'border-sylla-border'}`}
						style={{ backgroundColor: color.background }}
					/>
				))}
			</View>
			<AppText variant="caption" className="text-sylla-muted">
				Your materials and calendar markers will use this color too.
			</AppText>
			{(value.icon !== null || value.color !== null) && (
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
