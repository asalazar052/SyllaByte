import { Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { SourceNote } from '@/components/ui/source-note';
import { TextField } from '@/components/ui/text-field';
import {
	formatWeight,
	type GradingDraft,
	gradingProblem,
	parseWeight,
} from '@/domain/grades/grade-math';

export function GradingEditor({
	value,
	onChange,
	disabled = false,
}: {
	value: GradingDraft;
	onChange: (value: GradingDraft) => void;
	disabled?: boolean;
}) {
	const problem = gradingProblem(value);
	const total = value.categories.reduce((sum, c) => sum + (parseWeight(c.weight) ?? 0), 0);
	return (
		<View className="gap-4">
			<AppText
				variant="caption"
				className={problem ? 'text-sylla-brown' : 'text-sylla-muted'}
			>
				{value.categories.length
					? `Total weight: ${formatWeight(total)}${problem ? ' · Setup needs review' : ''}`
					: 'No grading weights identified. You can add categories now or set up the calculator later.'}
			</AppText>
			{value.categories.map((category, index) => (
				<View key={category.id} className="gap-2 border-t border-sylla-border pt-3">
					<View className="flex-row items-start gap-3">
						<View className="flex-1">
							<TextField
								label="Category"
								value={category.name}
								maxLength={120}
								editable={!disabled}
								onChangeText={(name) =>
									onChange({
										...value,
										categories: value.categories.map((c, i) =>
											i === index ? { ...c, name, edited: true } : c,
										),
									})
								}
							/>
						</View>
						<View className="w-24">
							<TextField
								label="Weight (%)"
								keyboardType="decimal-pad"
								maxLength={7}
								value={category.weight}
								editable={!disabled}
								onChangeText={(weight) =>
									onChange({
										...value,
										categories: value.categories.map((c, i) =>
											i === index ? { ...c, weight, edited: true } : c,
										),
									})
								}
							/>
						</View>
					</View>
					<SourceNote source={category.source} />
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`Remove ${category.name || 'category'}`}
						disabled={disabled}
						onPress={() =>
							onChange({
								...value,
								categories: value.categories.filter((_, i) => i !== index),
							})
						}
						className="min-h-11 justify-center self-end px-2"
					>
						<AppText variant="caption" className="text-sylla-danger">
							Remove category
						</AppText>
					</Pressable>
				</View>
			))}
			{value.categories.length > 0 && problem && (
				<AppText variant="caption" className="text-sylla-brown">
					{problem} You can save this setup and finish it later; a grade will appear when
					the weights are complete.
				</AppText>
			)}
			{value.notes.map((note, index) => (
				<AppText key={index} variant="caption" className="text-sylla-brown">
					{note}
				</AppText>
			))}
			<AppButton
				label="Add category"
				variant="secondary"
				disabled={disabled || value.categories.length >= 50}
				onPress={() =>
					onChange({
						...value,
						categories: [
							...value.categories,
							{
								id: `new-${Date.now()}-${value.categories.length}`,
								name: '',
								weight: '',
								edited: true,
							},
						],
					})
				}
			/>
		</View>
	);
}
