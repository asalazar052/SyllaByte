import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-action';
import { deleteCourse } from '@/domain/commands';

// The confirmation that comes before a course is deleted. The screen decides when to show it, and `onDeleted`
// runs once the course is gone so that screen can close.
export function DeleteCourseDialog({
	id,
	code,
	visible,
	onClose,
	onDeleted,
}: {
	id: number;
	code: string;
	visible: boolean;
	onClose: () => void;
	onDeleted: () => void;
}) {
	return (
		<ConfirmDeleteDialog
			visible={visible}
			onClose={onClose}
			label="Delete course"
			title={`Delete ${code}?`}
			message="This removes the course, its dates, materials, and saved syllabus from this device. This can't be undone."
			failureMessage="Couldn't delete this course. Please try again."
			onDelete={() => deleteCourse(id)}
			onDeleted={onDeleted}
		/>
	);
}
