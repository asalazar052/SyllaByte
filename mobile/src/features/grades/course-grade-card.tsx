import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { gradingCategoriesQuery } from '@/db/grading';

import { calculateGrade } from './grade-math';

export function CourseGradeCard({ courseId }: { courseId: number }) {
	const { data: categories } = useLiveQuery(gradingCategoriesQuery(courseId), [courseId]);
	const result = calculateGrade(categories);
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel="Open grade calculator"
			onPress={() =>
				router.push({ pathname: '/courses/[id]/grades', params: { id: courseId } })
			}
		>
			<AppCard className="gap-4 border-sylla-navy bg-sylla-navy">
				<View className="flex-row items-center gap-3">
					<AppIcon name="calculator" size={21} tintColor="#FFFFFF" />
					<AppText variant="heading" className="flex-1 text-white">
						Grade calculator
					</AppText>
					<AppIcon name="chevron" size={17} tintColor="#FFFFFF" />
				</View>
				<View className="flex-row items-center justify-between gap-3">
					<AppText variant="title" className="text-white">
						{result.grade === null ? '—' : `${result.grade.toFixed(1)}%`}
					</AppText>
					<AppText variant="caption" className="flex-1 text-right text-white/70">
						{!categories.length
							? 'Set up from your syllabus'
							: !result.validWeights
								? 'Review grading weights'
								: result.grade === null
									? 'Add earned / possible points'
									: 'Current weighted grade'}
					</AppText>
				</View>
			</AppCard>
		</Pressable>
	);
}
