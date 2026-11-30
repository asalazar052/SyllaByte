import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from './app-text';
import { ConfirmDialog } from './confirm-dialog';

type DeleteDetails = {
	// Names the final choice in the dialog ('Delete course').
	label: string;
	title: string;
	message: string;
	// Shown if `onDelete` throws.
	failureMessage: string;
	// Does the deleting, and throws if it can't.
	onDelete: () => void;
	// Runs once it is gone, so the screen showing it can close.
	onDeleted: () => void;
};

// The question that comes before deleting something, opened and closed by whoever shows it. It locks while the
// delete runs and shows `failureMessage` if it fails.
export function ConfirmDeleteDialog({
	visible,
	onClose,
	label,
	title,
	message,
	failureMessage,
	onDelete,
	onDeleted,
}: DeleteDetails & { visible: boolean; onClose: () => void }) {
	const [error, setError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	const busy = useRef(false);

	function cancel() {
		if (!busy.current) {
			onClose();
			setError(null);
		}
	}

	function confirm() {
		if (busy.current) return;
		busy.current = true;
		setDeleting(true);
		setError(null);
		try {
			onDelete();
		} catch {
			setError(failureMessage);
			busy.current = false;
			setDeleting(false);
			return;
		}
		onClose();
		onDeleted();
	}

	return (
		<ConfirmDialog
			visible={visible}
			title={title}
			message={message}
			confirmLabel={label}
			busy={deleting}
			error={error}
			onCancel={cancel}
			onConfirm={confirm}
		/>
	);
}

// A red button that asks before deleting something, for a screen where deleting is a button of its own.
export function ConfirmDeleteAction({
	className = '',
	...details
}: DeleteDetails & { className?: string }) {
	const [confirming, setConfirming] = useState(false);
	return (
		<View className={`${className} border-t border-sylla-border pt-4`}>
			<Pressable
				accessibilityRole="button"
				onPress={() => setConfirming(true)}
				className="min-h-12 items-center justify-center"
			>
				<AppText variant="label" className="text-red-700">
					{details.label}
				</AppText>
			</Pressable>
			<ConfirmDeleteDialog
				{...details}
				visible={confirming}
				onClose={() => setConfirming(false)}
			/>
		</View>
	);
}
