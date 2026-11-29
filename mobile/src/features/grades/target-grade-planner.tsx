import { useState } from 'react';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { calculateTarget, type GradeEntry, parsePoints } from '@/domain/grades/grade-math';

const presets = [9500, 9000, 8500, 8000, 7500, 7000, 6000];
export function TargetGradePlanner({
	entries,
	target,
	onChange,
	pending = false,
	invalid = false,
}: {
	entries: (GradeEntry & { name: string })[];
	target: number;
	onChange: (target: number) => void;
	pending?: boolean;
	invalid?: boolean;
}) {
	const [editing, setEditing] = useState(false);
	const [text, setText] = useState('');
	const [error, setError] = useState<string>();
	const result = calculateTarget(entries, target / 100);
	const values = presets.includes(target) ? presets : [target, ...presets];
	const names = entries
		.filter((c) => c.earned === null || c.possible === null || c.possible <= 0)
		.map((c) => c.name);
	const subjects =
		names.length <= 2 ? names.join(' and ') : `${names.length} categories without scores`;
	function apply(value: number) {
		try {
			onChange(value);
			setEditing(false);
			setError(undefined);
		} catch {
			setError('Could not save your target. Try again.');
		}
	}
	let value: string | null = null;
	let description: string;
	if (pending || invalid)
		description = invalid
			? 'Correct the invalid points to update this estimate.'
			: 'Finish editing your points to update this estimate.';
	else if (result.status === 'invalid-weights')
		description = 'Finish your grading weights so they total 100% to plan a target.';
	else if (result.status === 'invalid-target')
		description = 'Choose a target between 0% and 100%.';
	else if (result.status === 'complete') {
		value = result.reached ? 'Reached' : 'Below target';
		description = 'Every category has a score. Update your points as more work is graded.';
	} else if (result.status === 'secured') {
		value = '0.0%';
		description = `needed in ${subjects}, assuming your entered averages stay fixed.`;
	} else if (result.status === 'unreachable') {
		value = '>100%';
		description = `would be needed in ${subjects}. This target is above the standard maximum under this scenario.`;
	} else {
		value = `${(Math.ceil(result.required * 10 - 1e-9) / 10).toFixed(1)}%`;
		description = `needed in ${subjects} to finish with ${target / 100}% overall.`;
	}
	return (
		<AppCard className="gap-3.5 border-sylla-green bg-sylla-green p-[17px]">
			<View className="flex-row items-center justify-between gap-2">
				<AppText variant="heading" className="flex-1 text-[15px]">
					What will it take?
				</AppText>
				<View className="w-28">
					<SelectField<number | string>
						label="Target percentage"
						compact
						selected={target}
						options={[
							...values.map((value) => ({ value, label: `${value / 100}%` })),
							{ value: 'custom', label: 'Custom target…' },
						]}
						onSelect={(value) => {
							if (value === 'custom') {
								setText(String(target / 100));
								setEditing(true);
								setError(undefined);
							} else if (typeof value === 'number') apply(value);
						}}
					/>
				</View>
			</View>
			{editing && (
				<View className="gap-2">
					<TextField
						label="Target (%)"
						keyboardType="decimal-pad"
						value={text}
						maxLength={6}
						onChangeText={setText}
					/>
					<View className="flex-row gap-2">
						<View className="flex-1">
							<AppButton
								label="Cancel"
								variant="tertiary"
								onPress={() => {
									setEditing(false);
									setError(undefined);
								}}
							/>
						</View>
						<View className="flex-1">
							<AppButton
								label="Apply target"
								variant="secondary"
								onPress={() => {
									const number = parsePoints(text);
									if (
										number === null ||
										number > 100 ||
										!/^\d+(?:[.,]\d{1,2})?$/.test(text.trim())
									) {
										setError(
											'Enter a target from 0% to 100%, with up to two decimal places.',
										);
										return;
									}
									apply(Math.round(number * 100));
								}}
							/>
						</View>
					</View>
				</View>
			)}
			<View className="flex-row flex-wrap items-center gap-3.5">
				{value && (
					<AppText className="font-inter-semibold text-[31px] text-sylla-forest">
						{value}
					</AppText>
				)}
				<AppText
					variant="caption"
					className="min-w-[140px] flex-1 leading-[18px] text-sylla-forest"
				>
					{description}
				</AppText>
			</View>
			{error && (
				<AppText variant="caption" accessibilityRole="alert" className="text-sylla-brown">
					{error}
				</AppText>
			)}
			<AppText variant="caption" className="leading-[17px] text-sylla-forest">
				Scenario estimate: your other category averages stay fixed. This is the percentage
				needed in the remaining category, not a prediction of future grades.
			</AppText>
		</AppCard>
	);
}
