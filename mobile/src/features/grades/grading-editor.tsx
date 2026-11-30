import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import {
	DataTable,
	RemoveButton,
	TableAddRow,
	type TableColumn,
	TableInput,
	TableRow,
} from '@/components/ui/data-table';
import { SourceNote } from '@/components/ui/source-note';
import {
	formatWeight,
	type GradingDraft,
	gradingProblem,
	parseWeight,
} from '@/domain/grades/grade-math';

const GRADING_COLUMNS: TableColumn[] = [
	{ label: 'Category', flex: 1 },
	{ label: 'Weight (%)', width: 104 },
];

// A new category's id, which only has to differ from the others in the table.
function newCategoryId(count: number) {
	return `new-${Date.now()}-${count}`;
}

const MAX_CATEGORIES = 50;

// The grading categories and their weights, as a table to type into. Each row ends in a minus that removes it.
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
	function addCategory() {
		onChange({
			...value,
			categories: [
				...value.categories,
				{ id: newCategoryId(value.categories.length), name: '', weight: '', edited: true },
			],
		});
	}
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
			{value.categories.length > 0 && (
				<DataTable columns={GRADING_COLUMNS}>
					{value.categories.map((category, index) => (
						<TableRow key={category.id}>
							<TableInput
								column={GRADING_COLUMNS[0]}
								note={
									category.source ? (
										<SourceNote source={category.source} />
									) : undefined
								}
								label={`Category name · ${category.name || index + 1}`}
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
							<TableInput
								column={GRADING_COLUMNS[1]}
								label={`Weight (%) · ${category.name || index + 1}`}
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
							<RemoveButton
								label={`Remove ${category.name || 'category'}`}
								disabled={disabled}
								onPress={() =>
									onChange({
										...value,
										categories: value.categories.filter((_, i) => i !== index),
									})
								}
							/>
						</TableRow>
					))}
					<TableAddRow
						label="Add category"
						disabled={disabled || value.categories.length >= MAX_CATEGORIES}
						onPress={addCategory}
					/>
				</DataTable>
			)}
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
			{value.categories.length === 0 && (
				<AppButton
					label="Add category"
					variant="secondary"
					disabled={disabled}
					onPress={addCategory}
				/>
			)}
		</View>
	);
}
