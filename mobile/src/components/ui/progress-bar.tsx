import { View } from 'react-native';

// A thin bar filled to `progress`, a number from 0 to 1. It is decorative: screen readers skip it, so whatever it
// stands for should also be said in words next to it.
export function ProgressBar({ progress }: { progress: number }) {
	const filled = Math.min(1, Math.max(0, progress));
	return (
		<View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			className="h-[5px] overflow-hidden rounded-full bg-sylla-paleBlue/60"
		>
			<View
				className="h-[5px] rounded-full bg-sylla-blue"
				style={{ width: `${filled * 100}%` }}
			/>
		</View>
	);
}
