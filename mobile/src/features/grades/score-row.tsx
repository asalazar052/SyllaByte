import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { TextField } from '@/components/ui/text-field';
import { type SavedGradingCategory, saveScorePoints } from '@/db/grading';

import { parsePoints } from './grade-math';

export function ScoreRow({
	category,
	onInvalid,
	onDirty,
	registerCommit,
}: {
	category: SavedGradingCategory;
	onInvalid: (id: number, invalid: boolean) => void;
	onDirty: (id: number, dirty: boolean) => void;
	registerCommit: (id: number, commit: (() => boolean) | null) => void;
}) {
	const [points, setPoints] = useState({
		earned: category.earned === null ? '' : String(category.earned),
		possible: category.possible === null ? '' : String(category.possible),
	});
	const latestPoints = useRef(points);
	const [error, setError] = useState<string>();
	function change(field: 'earned' | 'possible', text: string) {
		const next = { ...latestPoints.current, [field]: text };
		latestPoints.current = next;
		setPoints(next);
		setError(undefined);
		onDirty(category.id, true);
	}
	function finish() {
		const current = latestPoints.current;
		const earned = current.earned.trim() ? parsePoints(current.earned) : null;
		const possible = current.possible.trim() ? parsePoints(current.possible) : null;
		let message =
			current.earned.trim() && earned === null
				? 'Enter earned points of zero or more.'
				: current.possible.trim() && (possible === null || possible === 0)
					? 'Possible points must be above zero.'
					: undefined;
		if (!message) {
			try {
				saveScorePoints(category.courseId, category.id, earned, possible);
			} catch {
				message = 'Could not save points. Edit this value to retry.';
			}
		}
		setError(message);
		onInvalid(category.id, !!message);
		onDirty(category.id, !!message);
		return !message;
	}
	// Done explicitly commits the latest text, without depending on native blur event order.
	useEffect(() => {
		registerCommit(category.id, finish);
		return () => registerCommit(category.id, null);
	});
	const percentage =
		category.earned !== null && category.possible !== null
			? ((category.earned / category.possible) * 100).toFixed(1)
			: null;
	return (
		<View className="gap-3 border-t border-sylla-border pt-4">
			<View className="flex-row items-center justify-between gap-3">
				<AppText variant="label" className="flex-1">
					{category.name}
				</AppText>
				<AppText variant="caption" className="text-sylla-muted">
					{category.weight === null ? 'Set weight' : `${category.weight / 100}% weight`}
				</AppText>
			</View>
			<View className="flex-row items-end gap-3">
				<View className="flex-1">
					<TextField
						label="Earned points"
						accessibilityLabel={`Earned points · ${category.name}`}
						keyboardType="decimal-pad"
						value={points.earned}
						maxLength={16}
						onChangeText={(text) => change('earned', text)}
						onEndEditing={finish}
					/>
				</View>
				<AppText className="pb-3 text-sylla-muted">/</AppText>
				<View className="flex-1">
					<TextField
						label="Possible points"
						accessibilityLabel={`Possible points · ${category.name}`}
						keyboardType="decimal-pad"
						value={points.possible}
						maxLength={16}
						onChangeText={(text) => change('possible', text)}
						onEndEditing={finish}
					/>
				</View>
			</View>
			{error ? (
				<AppText variant="caption" accessibilityRole="alert" className="text-sylla-brown">
					{error}
				</AppText>
			) : (
				<AppText variant="caption" className="text-sylla-muted">
					{percentage === null
						? 'Enter both values to include this category.'
						: `Category score: ${percentage}%`}
				</AppText>
			)}
		</View>
	);
}
