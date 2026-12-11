import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withRepeat,
	withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import type { TutorialScroller, TutorialView } from '@/hooks/use-tutorial';

import type { TutorialStep } from './steps';

export type TutorialTargets = Map<
	string,
	{
		view: TutorialView;
		scroller: TutorialScroller | null;
	}
>;

type Rect = { x: number; y: number; width: number; height: number };

const DIM = 'rgba(16, 30, 46, 0.82)';
// How far the spotlight reaches past what it points at.
const PAD = 8;
// How soon a missing target gives way to a card in the middle, so a step that can't find its target can still be skipped.
const STALLED_MS = 1500;
// How often the spotlight checks that its target hasn't moved, such as when the screen scrolls or loads more.
const MEASURE_MS = 150;

const sameRect = (a: Rect, b: Rect) =>
	a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

// A white outline around the spotlight, which breathes while the step is waiting for a tap.
function Ring({ hole, pulse }: { hole: Rect; pulse: boolean }) {
	const reduceMotion = useReducedMotion();
	const progress = useSharedValue(0);
	useEffect(() => {
		if (!pulse || reduceMotion) {
			progress.set(0);
			return;
		}
		progress.set(
			withRepeat(
				withTiming(1, { duration: 850, easing: Easing.inOut(Easing.ease) }),
				-1,
				true,
			),
		);
	}, [pulse, reduceMotion, progress]);
	const style = useAnimatedStyle(() => ({
		transform: [{ scale: 1 + progress.get() * 0.05 }],
		opacity: 1 - progress.get() * 0.4,
	}));
	return (
		<Animated.View
			pointerEvents="none"
			style={[
				{
					position: 'absolute',
					left: hole.x,
					top: hole.y,
					width: hole.width,
					height: hole.height,
					borderRadius: 16,
					borderWidth: 2.5,
					borderColor: '#FFFFFF',
				},
				style,
			]}
		/>
	);
}

// Dims the app except for what the current step points at, which stays tappable when the step waits for a tap,
// and explains it in a card beside it.
export function TutorialOverlay({
	step,
	index,
	total,
	targets,
	settling,
	onNext,
	onFinish,
}: {
	step: TutorialStep;
	index: number;
	total: number;
	targets: TutorialTargets;
	// The step was tapped and what the tap did is playing out: the spotlight and card stay, and the outline stops pulsing.
	settling: boolean;
	onNext: () => void;
	onFinish: () => void;
}) {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const pathname = usePathname();
	const targetId = step.target;
	const onRightTab = pathname === step.path;
	// The target's place on screen, kept with the step it was measured for so a new step never uses the last one's.
	const [measured, setMeasured] = useState<{ stepId: string; rect: Rect } | null>(null);
	const [stalledStep, setStalledStep] = useState<string | null>(null);
	const [tipHeight, setTipHeight] = useState(0);
	const rect = onRightTab && measured?.stepId === step.id ? measured.rect : null;
	const stalled = stalledStep === step.id;

	useEffect(() => {
		const timer = setTimeout(() => setStalledStep(step.id), STALLED_MS);
		return () => clearTimeout(timer);
	}, [step.id]);

	// Finds the target and keeps checking where it is, bringing it into view if it is off the screen.
	useEffect(() => {
		if (!targetId || !onRightTab) return;
		let cancelled = false;
		let scrollingUntil = 0;
		function measure() {
			const target = targets.get(targetId!);
			if (!target) return;
			target.view.measureInWindow((x, y, w, h) => {
				if (cancelled || (w === 0 && h === 0)) return;
				const next = { x, y, width: w, height: h };
				setMeasured((current) =>
					current?.stepId === step.id && sameRect(current.rect, next)
						? current
						: { stepId: step.id, rect: next },
				);
				const { scroller } = target;
				if (!scroller || Date.now() < scrollingUntil) return;
				void scroller.viewport().then((viewport) => {
					if (cancelled || !viewport) return;
					const margin = 12;
					const outside =
						y < viewport.y + margin || y + h > viewport.y + viewport.height - margin;
					if (!outside || h > viewport.height - 2 * margin) return;
					scrollingUntil = Date.now() + 700;
					scroller.scrollBy(y - (viewport.y + viewport.height * 0.3));
				});
			});
		}
		measure();
		const timer = setInterval(measure, MEASURE_MS);
		return () => {
			cancelled = true;
			clearInterval(timer);
		};
	}, [step.id, targetId, onRightTab, targets]);

	const hole: Rect | null = rect && {
		x: Math.max(0, rect.x - PAD),
		y: Math.max(0, rect.y - PAD),
		width: Math.min(width, rect.x + rect.width + PAD) - Math.max(0, rect.x - PAD),
		height: Math.min(height, rect.y + rect.height + PAD) - Math.max(0, rect.y - PAD),
	};
	const waitsForTap = step.advance === 'tap';
	const showCard = !targetId || hole !== null || stalled;

	// Under the spotlight when there is room, otherwise above it, and in the middle when there is no spotlight.
	const gap = 14;
	const below = hole ? hole.y + hole.height + gap : 0;
	const cardTop = !hole
		? Math.max(insets.top, (height - tipHeight) / 2)
		: below + tipHeight <= height - insets.bottom - 16
			? below
			: Math.max(insets.top + 16, hole.y - gap - tipHeight);

	const dim = { position: 'absolute', backgroundColor: DIM } as const;
	return (
		<View
			pointerEvents="box-none"
			style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}
		>
			{hole ? (
				<>
					<View style={[dim, { left: 0, top: 0, width, height: hole.y }]} />
					<View style={[dim, { left: 0, top: hole.y + hole.height, width, bottom: 0 }]} />
					<View
						style={[dim, { left: 0, top: hole.y, width: hole.x, height: hole.height }]}
					/>
					<View
						style={[
							dim,
							{
								left: hole.x + hole.width,
								top: hole.y,
								right: 0,
								height: hole.height,
							},
						]}
					/>
					{/* Something to read and not to use is covered, so a tap on it does nothing. */}
					{!waitsForTap && (
						<View
							style={{
								position: 'absolute',
								left: hole.x,
								top: hole.y,
								width: hole.width,
								height: hole.height,
							}}
						/>
					)}
					<Ring hole={hole} pulse={waitsForTap && !settling} />
				</>
			) : (
				<View style={[StyleSheet.absoluteFill, dim]} />
			)}
			{showCard && (
				<View
					key={step.id}
					accessibilityViewIsModal
					onLayout={(event) => setTipHeight(event.nativeEvent.layout.height)}
					style={{
						position: 'absolute',
						left: 16,
						right: 16,
						top: cardTop,
						alignItems: 'center',
						opacity: tipHeight > 0 ? 1 : 0,
					}}
				>
					<View className="w-full max-w-sm gap-3 rounded-2xl bg-sylla-surface p-4">
						<AppText variant="eyebrow" className="text-sylla-blue">
							STEP {index + 1} OF {total}
						</AppText>
						<AppText variant="heading" accessibilityRole="header">
							{step.title}
						</AppText>
						<AppText className="text-sylla-muted">{step.body}</AppText>
						{waitsForTap && (
							<AppText variant="caption" className="text-sylla-blue">
								Tap the highlighted spot to continue.
							</AppText>
						)}
						<View className="flex-row items-center justify-between gap-3">
							<Pressable
								accessibilityRole="button"
								onPress={onFinish}
								hitSlop={8}
								className="min-h-11 justify-center"
							>
								<AppText variant="action" className="text-sylla-muted">
									Skip tour
								</AppText>
							</Pressable>
							{!waitsForTap ? (
								<View className="min-w-0 flex-1 items-end">
									<AppButton label={step.nextLabel ?? 'Next'} onPress={onNext} />
								</View>
							) : step.finishLabel ? (
								<AppButton
									variant="secondary"
									label={step.finishLabel}
									onPress={onFinish}
								/>
							) : null}
						</View>
					</View>
				</View>
			)}
		</View>
	);
}
