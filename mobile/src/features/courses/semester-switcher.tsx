import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { SyllaColors } from '@/constants/theme';

type Option = { id: number; name: string };
type Anchor = { x: number; y: number };

// How tall the list gets before it scrolls.
const MAX_LIST_HEIGHT = 288;

// The name of the semester being looked at. When there is more than one, a small chevron sits beside it, and
// pressing the name opens a list under it to switch to any of them. With only one, it is plain text.
export function SemesterSwitcher({
	semesters,
	selectedId,
	onSelect,
}: {
	semesters: Option[];
	selectedId: number | undefined;
	onSelect: (id: number) => void;
}) {
	const button = useRef<ComponentRef<typeof Pressable>>(null);
	const window = useWindowDimensions();
	const [anchor, setAnchor] = useState<Anchor | null>(null);
	const selected = semesters.find((item) => item.id === selectedId);
	const name = selected?.name ?? '';

	if (semesters.length < 2) {
		return (
			<AppText variant="section" accessibilityRole="header">
				{name}
			</AppText>
		);
	}

	function open() {
		button.current?.measureInWindow((x, y, _width, height) =>
			setAnchor({ x, y: y + height + 6 }),
		);
	}

	return (
		<>
			<Pressable
				ref={button}
				collapsable={false}
				accessibilityRole="button"
				accessibilityLabel={`${name}, semester`}
				accessibilityHint="Switches to another semester"
				aria-expanded={anchor !== null}
				onPress={open}
				hitSlop={8}
				className="flex-row items-center gap-1 active:opacity-70"
			>
				<AppText variant="section" accessibilityRole="header">
					{name}
				</AppText>
				<AppIcon name="chevron-down" size={16} tintColor={SyllaColors.muted} />
			</Pressable>
			<Modal
				visible={anchor !== null}
				transparent
				animationType="fade"
				statusBarTranslucent
				onRequestClose={() => setAnchor(null)}
			>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Close semester list"
					onPress={() => setAnchor(null)}
					className="absolute inset-0"
				/>
				{anchor && (
					<View
						accessibilityViewIsModal
						className="absolute min-w-48 overflow-hidden rounded-small border border-sylla-border bg-sylla-surface"
						style={{
							top: anchor.y,
							left: Math.min(anchor.x, Math.max(16, window.width - 208)),
							maxHeight: MAX_LIST_HEIGHT,
						}}
					>
						<ScrollView bounces={false}>
							{semesters.map((item, index) => {
								const isSelected = item.id === selectedId;
								return (
									<Pressable
										key={item.id}
										accessibilityRole="menuitem"
										accessibilityState={{ selected: isSelected }}
										onPress={() => {
											setAnchor(null);
											onSelect(item.id);
										}}
										className={`min-h-12 flex-row items-center justify-between gap-3 px-4 active:bg-sylla-background ${index > 0 ? 'border-t border-sylla-border' : ''}`}
									>
										<AppText
											variant="label"
											className={isSelected ? 'text-sylla-blue' : undefined}
										>
											{item.name}
										</AppText>
										{isSelected && (
											<View className="size-2 rounded-full bg-sylla-blue" />
										)}
									</Pressable>
								);
							})}
						</ScrollView>
					</View>
				)}
			</Modal>
		</>
	);
}
