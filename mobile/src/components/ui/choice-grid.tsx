import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

// Lays items out in rows of `columns`, with empty cells filling the last row so every tile is the same size.
// Each row splits its width evenly between the cells, which keeps tiles square without sizing them in percentages.
export function ChoiceGrid<T>({
	columns,
	items,
	label,
	children,
}: {
	columns: number;
	items: readonly T[];
	// What a screen reader calls the group, such as 'Course color'.
	label?: string;
	children: (item: T) => ReactNode;
}) {
	const rows: T[][] = [];
	for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
	return (
		<View accessibilityRole="radiogroup" accessibilityLabel={label} className="gap-2.5">
			{rows.map((row, index) => (
				<View key={index} className="flex-row gap-2.5">
					{Array.from({ length: columns }, (_, cell) => {
						const item = row[cell];
						return (
							<View key={cell} className="flex-1">
								{item === undefined ? null : children(item)}
							</View>
						);
					})}
				</View>
			))}
		</View>
	);
}

// One square tile in a grid, filled with `fill`. The chosen one gets a navy ring.
export function ChoiceTile({
	label,
	selected,
	onPress,
	fill,
	disabled = false,
	children,
}: {
	label: string;
	selected: boolean;
	onPress: () => void;
	fill: string;
	disabled?: boolean;
	children?: ReactNode;
}) {
	return (
		<Pressable
			accessibilityRole="radio"
			accessibilityLabel={label}
			accessibilityState={{ selected, checked: selected, disabled }}
			disabled={disabled}
			onPress={onPress}
			className={`aspect-square items-center justify-center rounded-small border-2 active:opacity-75 ${selected ? 'border-sylla-navy' : 'border-sylla-border'}`}
			style={{ backgroundColor: fill }}
		>
			{children}
		</Pressable>
	);
}
