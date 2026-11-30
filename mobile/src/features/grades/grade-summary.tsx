import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { calculateGrade, formatWeight, type GradeEntry } from '@/domain/grades/grade-math';

export function GradeSummary({
	title,
	entries,
	invalid = false,
}: {
	title: string;
	entries: GradeEntry[];
	invalid?: boolean;
}) {
	const result = calculateGrade(entries);
	return (
		<View className="gap-4 rounded-[22px] bg-sylla-navy p-5">
			<AppText variant="caption" className="text-white/70">
				CURRENT GRADE · {title.toUpperCase()}
			</AppText>
			<AppText className="font-inter-semibold text-[42px] text-white">
				{result.grade === null || invalid ? '—' : `${result.grade.toFixed(1)}%`}
			</AppText>
			<View className="h-1 overflow-hidden rounded-full bg-sylla-blue">
				<View
					className="h-1 rounded-full bg-sylla-green"
					style={{
						width: `${result.validWeights ? Math.min(100, result.enteredWeight / 100) : 0}%`,
					}}
				/>
			</View>
			<AppText variant="caption" className="text-white/70">
				{invalid
					? 'Correct the points below to calculate your grade.'
					: !result.validWeights
						? 'Finish grading weights to calculate your grade.'
						: `${formatWeight(result.enteredWeight)} of weight has scores · Blank categories excluded`}
			</AppText>
		</View>
	);
}
