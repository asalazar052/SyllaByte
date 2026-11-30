import type { ReactNode } from 'react';
import { Pressable, TextInput, type TextInputProps, View } from 'react-native';
import { twMerge } from 'tailwind-merge';

import { SyllaColors } from '@/constants/theme';

import { AppText } from './app-text';

// A column of a table: its heading, and how wide it is. `flex` shares the room left over between columns, and
// `width` fixes a column to that many points instead.
export type TableColumn = { label: string; flex?: number; width?: number };

const cellSize = (column: TableColumn) =>
	column.width === undefined ? { flex: column.flex ?? 1 } : { width: column.width };

// The room taken by each row's remove button, which the heading row leaves blank.
const REMOVE_WIDTH = 44;
// The line between two cells. A cell's own line is drawn inside it, so the plus under the last row, which has its
// line on its left, is this much wider than the minuses above it to put that line where theirs are.
const DIVIDER_WIDTH = 1;

// A table of rows the user types into: a heading row, then `TableRow`s made of `TableInput`s, each ending in a
// `RemoveButton`, and optionally a `TableAddRow` at the bottom. Nothing is drawn for the rows when there are none,
// so the screen decides what to say instead.
export function DataTable({ columns, children }: { columns: TableColumn[]; children: ReactNode }) {
	return (
		<View className="overflow-hidden rounded-small border border-sylla-border bg-sylla-surface">
			<View accessibilityRole="header" className="flex-row bg-sylla-background">
				{columns.map((column) => (
					<View
						key={column.label}
						style={cellSize(column)}
						className="min-w-0 border-r border-sylla-border"
					>
						<View className="px-3 py-2">
							<AppText
								variant="micro"
								numberOfLines={1}
								className="font-inter-medium text-sylla-blue"
							>
								{column.label}
							</AppText>
						</View>
					</View>
				))}
				<View style={{ width: REMOVE_WIDTH }} />
			</View>
			{children}
		</View>
	);
}

// One row of a table. Its cells stretch to the row's height, so the lines between them reach the bottom of it.
export function TableRow({ children }: { children: ReactNode }) {
	return <View className="flex-row items-stretch border-t border-sylla-border">{children}</View>;
}

// A cell that is a text box with an underline, so it reads as something to type in while the table's own lines
// are what you see around it. `label` is what a screen reader calls it, since its heading is up in the header
// row. `note` goes under the text, inside the cell, and wraps within it. Anything else is handed to the input.
export function TableInput({
	label,
	column,
	note,
	className,
	editable = true,
	...props
}: TextInputProps & { label: string; column: TableColumn; note?: ReactNode }) {
	return (
		<View style={cellSize(column)} className="min-w-0 border-r border-sylla-border">
			<TextInput
				accessibilityLabel={label}
				autoCorrect={false}
				placeholderTextColor={SyllaColors.muted}
				editable={editable}
				{...props}
				className={twMerge(
					'mx-3 my-3 border-b px-0 py-1 font-inter text-[13px] text-sylla-navy',
					editable ? 'border-sylla-softBlue' : 'border-transparent',
					className,
				)}
			/>
			{note && <View className="px-3 pb-2.5">{note}</View>}
		</View>
	);
}

// A plus or minus drawn as bars, so the two are exactly as thick as each other and take any color.
const MARK_SIZE = 16;
const MARK_THICKNESS = 2;
function Mark({ kind, color }: { kind: 'plus' | 'minus'; color: string }) {
	const bar = {
		position: 'absolute',
		backgroundColor: color,
		borderRadius: MARK_THICKNESS / 2,
	} as const;
	return (
		<View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			className="items-center justify-center"
			style={{ width: MARK_SIZE, height: MARK_SIZE }}
		>
			<View style={{ ...bar, width: MARK_SIZE, height: MARK_THICKNESS }} />
			{kind === 'plus' && (
				<View style={{ ...bar, width: MARK_THICKNESS, height: MARK_SIZE }} />
			)}
		</View>
	);
}

// A row's cells are at least this tall, and the minus and plus sit level with the first line of text.
const CELL_HEIGHT = 48;

// The minus at the end of a row that removes it.
export function RemoveButton({
	label,
	onPress,
	disabled = false,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
}) {
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ disabled }}
			disabled={disabled}
			onPress={onPress}
			className="items-center justify-center self-start active:opacity-60"
			style={{ width: REMOVE_WIDTH, height: CELL_HEIGHT }}
		>
			<Mark kind="minus" color={SyllaColors.danger} />
		</Pressable>
	);
}

// A green plus in a cell of its own under the last row, at the far right, that adds a row.
export function TableAddRow({
	label,
	onPress,
	disabled = false,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
}) {
	return (
		<View className="flex-row justify-end border-t border-sylla-border">
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={label}
				accessibilityState={{ disabled }}
				disabled={disabled}
				onPress={onPress}
				className="items-center justify-center border-l border-sylla-border active:opacity-60"
				style={{ width: REMOVE_WIDTH + DIVIDER_WIDTH, height: CELL_HEIGHT }}
			>
				<Mark kind="plus" color={SyllaColors.forest} />
			</Pressable>
		</View>
	);
}
