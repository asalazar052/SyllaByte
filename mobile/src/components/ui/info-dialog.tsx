import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { AppText } from './app-text';

// A pop-up with an explanation in it and a single Done button, for help that shouldn't push the screen's own
// content down. Touching outside it, or the system back gesture, closes it too.
export function InfoDialog({
	visible,
	title,
	onClose,
	children,
}: {
	visible: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
}) {
	return (
		<Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
			<View className="flex-1 items-center justify-center p-6">
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Close"
					onPress={onClose}
					className="absolute inset-0 bg-black/50"
				/>
				<View
					accessibilityViewIsModal
					className="max-h-full w-full max-w-xl gap-4 rounded-2xl bg-sylla-surface p-6"
				>
					<AppText variant="section" accessibilityRole="header">
						{title}
					</AppText>
					<ScrollView className="shrink" contentContainerClassName="gap-3">
						{children}
					</ScrollView>
					<Pressable
						accessibilityRole="button"
						onPress={onClose}
						className="min-h-12 items-center justify-center self-end rounded-small bg-sylla-navy px-5 active:opacity-75"
					>
						<AppText variant="label" className="text-white">
							Done
						</AppText>
					</Pressable>
				</View>
			</View>
		</Modal>
	);
}
