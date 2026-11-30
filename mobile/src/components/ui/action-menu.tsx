import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

export type MenuItem = {
	label: string;
	onPress: () => void;
	// Draws the item in red, for something that can't be undone.
	destructive?: boolean;
};

type Anchor = { y: number; right: number };

// An ellipsis button that opens a short list of actions under it, at the right edge of the screen. Choosing one
// closes the list first and then runs the action, so an action that opens a dialog doesn't try to open it over
// the list while that is still leaving.
export function ActionMenu({ label, items }: { label: string; items: MenuItem[] }) {
	const button = useRef<ComponentRef<typeof Pressable>>(null);
	const window = useWindowDimensions();
	const [anchor, setAnchor] = useState<Anchor | null>(null);
	const pending = useRef<(() => void) | null>(null);

	function open() {
		button.current?.measureInWindow((x, y, width, height) =>
			setAnchor({ y: y + height + 6, right: Math.max(0, window.width - (x + width)) }),
		);
	}

	function runPending() {
		const action = pending.current;
		pending.current = null;
		action?.();
	}

	function choose(item: MenuItem) {
		pending.current = item.onPress;
		setAnchor(null);
		// iOS says when the list has left; elsewhere there is nothing to wait for.
		if (Platform.OS !== 'ios') runPending();
	}

	return (
		<>
			<Pressable
				ref={button}
				collapsable={false}
				accessibilityRole="button"
				accessibilityLabel={label}
				aria-expanded={anchor !== null}
				onPress={open}
				hitSlop={12}
				className="h-5 w-6 items-center justify-center active:opacity-70"
			>
				<AppIcon name="ellipsis" size={22} />
			</Pressable>
			<Modal
				visible={anchor !== null}
				transparent
				animationType="fade"
				statusBarTranslucent
				onRequestClose={() => setAnchor(null)}
				onDismiss={runPending}
			>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Close menu"
					onPress={() => setAnchor(null)}
					className="absolute inset-0"
				/>
				{anchor && (
					<View
						accessibilityViewIsModal
						className="absolute min-w-48 overflow-hidden rounded-small border border-sylla-border bg-sylla-surface"
						style={{ top: anchor.y, right: anchor.right }}
					>
						{items.map((item, index) => (
							<Pressable
								key={item.label}
								accessibilityRole="menuitem"
								onPress={() => choose(item)}
								className={`min-h-12 justify-center px-4 active:bg-sylla-background ${index > 0 ? 'border-t border-sylla-border' : ''}`}
							>
								<AppText
									variant="label"
									className={item.destructive ? 'text-red-700' : undefined}
								>
									{item.label}
								</AppText>
							</Pressable>
						))}
					</View>
				)}
			</Modal>
		</>
	);
}
