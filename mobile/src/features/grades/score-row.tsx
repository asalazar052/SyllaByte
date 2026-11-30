import { useEffect, useRef, useState } from 'react';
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
import { type SavedGradingCategory } from '@/db/queries';
import { saveScoreEntries } from '@/domain/commands';
import { parsePoints } from '@/domain/grades/grade-math';
import { type ScoreEntry } from '@/domain/grades/score-entries';

// A new entry's id: unique among the category's entries, and still so after a restart.
function newEntryId(count: number) {
	return `entry-${Date.now()}-${count}`;
}

// The entries of a category: what each was, the points earned, and the points it was out of.
const ENTRY_COLUMNS: TableColumn[] = [
	{ label: 'Entry', flex: 1 },
	{ label: 'Earned', width: 72 },
	{ label: 'Possible', width: 84 },
];

type EntryDraft = { id: string; name: string; earned: string; possible: string };
function initialEntries(category: SavedGradingCategory): EntryDraft[] {
	const entries = category.entries?.length
		? category.entries
		: category.earned !== null || category.possible !== null
			? [
					{
						id: 'previous',
						name: 'Previous total',
						earned: category.earned,
						possible: category.possible,
					},
				]
			: [];
	return entries.map((entry) => ({
		...entry,
		earned: entry.earned === null ? '' : String(entry.earned),
		possible: entry.possible === null ? '' : String(entry.possible),
	}));
}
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
	const [entries, setEntries] = useState(() => initialEntries(category));
	const latest = useRef(entries);
	const sequence = useRef(0);
	const [error, setError] = useState<string>();
	function change(id: string, field: 'name' | 'earned' | 'possible', text: string) {
		const next = latest.current.map((entry) =>
			entry.id === id ? { ...entry, [field]: text } : entry,
		);
		latest.current = next;
		setEntries(next);
		setError(undefined);
		onDirty(category.id, true);
	}
	function finish(next = latest.current) {
		const parsed: ScoreEntry[] = [];
		let message: string | undefined;
		for (const entry of next) {
			const earned = entry.earned.trim() ? parsePoints(entry.earned) : null;
			const possible = entry.possible.trim() ? parsePoints(entry.possible) : null;
			if (!entry.name.trim()) message = 'Give every entry a name.';
			else if (entry.earned.trim() && earned === null)
				message = `${entry.name}: enter earned points of zero or more.`;
			else if (entry.possible.trim() && (possible === null || possible === 0))
				message = `${entry.name}: possible points must be above zero.`;
			if (message) break;
			parsed.push({ id: entry.id, name: entry.name.trim(), earned, possible });
		}
		if (!message) {
			try {
				saveScoreEntries(category.courseId, category.id, parsed);
			} catch {
				message = 'Could not save entries. Check the points and try again.';
			}
		}
		setError(message);
		onInvalid(category.id, !!message);
		onDirty(category.id, !!message);
		if (!message) {
			latest.current = next;
			setEntries(next);
		}
		return !message;
	}
	function addEntry() {
		if (!finish()) return;
		const entry = {
			id: newEntryId(++sequence.current),
			name: `${category.name} ${latest.current.length + 1}`,
			earned: '',
			possible: '',
		};
		finish([...latest.current, entry]);
	}
	useEffect(() => {
		registerCommit(category.id, () => finish());
		return () => registerCommit(category.id, null);
	});
	const percentage =
		category.earned !== null && category.possible !== null
			? ((category.earned / category.possible) * 100).toFixed(1)
			: null;
	return (
		<View className="gap-3 border-b border-sylla-border pb-4">
			<View className="flex-row items-center justify-between gap-3">
				<AppText variant="label" className="flex-1">
					{category.name}
				</AppText>
				<AppText variant="caption" className="text-sylla-muted">
					{category.weight === null ? 'Set weight' : `${category.weight / 100}% weight`}
				</AppText>
			</View>
			{entries.length > 0 && (
				<DataTable columns={ENTRY_COLUMNS}>
					{entries.map((entry) => (
						<TableRow key={entry.id}>
							<TableInput
								column={ENTRY_COLUMNS[0]}
								label={`Entry name · ${entry.name} · ${category.name}`}
								value={entry.name}
								maxLength={120}
								onChangeText={(text) => change(entry.id, 'name', text)}
								onEndEditing={() => finish()}
							/>
							<TableInput
								column={ENTRY_COLUMNS[1]}
								label={`Earned points · ${entry.name} · ${category.name}`}
								keyboardType="decimal-pad"
								value={entry.earned}
								maxLength={16}
								onChangeText={(text) => change(entry.id, 'earned', text)}
								onEndEditing={() => finish()}
							/>
							<TableInput
								column={ENTRY_COLUMNS[2]}
								label={`Possible points · ${entry.name} · ${category.name}`}
								keyboardType="decimal-pad"
								value={entry.possible}
								maxLength={16}
								onChangeText={(text) => change(entry.id, 'possible', text)}
								onEndEditing={() => finish()}
							/>
							<RemoveButton
								label={`Remove ${entry.name} from ${category.name}`}
								onPress={() =>
									finish(latest.current.filter((item) => item.id !== entry.id))
								}
							/>
						</TableRow>
					))}
					<TableAddRow
						label="Add entry"
						disabled={entries.length >= 500}
						onPress={addEntry}
					/>
				</DataTable>
			)}
			{entries.length === 0 && (
				<AppButton label="Add entry" variant="secondary" onPress={addEntry} />
			)}
			{error ? (
				<AppText variant="caption" accessibilityRole="alert" className="text-sylla-danger">
					{error}
				</AppText>
			) : percentage !== null ? (
				<AppText variant="caption" className="text-sylla-muted">
					Total: {category.earned} / {category.possible} · Category score: {percentage}%
				</AppText>
			) : entries.length === 0 ? (
				<AppText variant="caption" className="text-sylla-muted">
					Add an entry with earned and possible points to score this category.
				</AppText>
			) : null}
			{entries.some((entry) => !entry.earned.trim() || !entry.possible.trim()) && (
				<AppText variant="caption" className="text-sylla-muted">
					Entries need both point values to count toward the total.
				</AppText>
			)}
		</View>
	);
}
