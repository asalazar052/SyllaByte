import Storage from 'expo-sqlite/kv-store';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { type TutorialApi, TutorialContext } from '@/hooks/use-tutorial';

import { NameScreen } from './name-screen';
import { TUTORIAL_STEPS } from './steps';
import { TutorialOverlay, type TutorialTargets } from './tutorial-overlay';

const COMPLETED_KEY = 'tutorial.completed';

// The tour starts by itself until it has been finished or skipped once. That is remembered on the device, and
// removing the app forgets it. Settings can start it again whenever the user asks.
function shouldShow() {
	try {
		return Storage.getItemSync(COMPLETED_KEY) !== 'true';
	} catch {
		return true;
	}
}

// Runs the first-time tour over the whole app: it knows which step is showing, which elements the screens have
// registered for it to point at, and when a tap on one of them should move it on.
export function TutorialProvider({ children }: { children: ReactNode }) {
	// The step showing, or null once the tour is over (or was never due).
	const [index, setIndex] = useState<number | null>(() => (shouldShow() ? 0 : null));
	// Whether the screen that asks what to call the user is up. It comes before the first step of the tour that
	// starts by itself on first launch, and not before one started again from Settings.
	const [askingName, setAskingName] = useState(index !== null);
	const [targets] = useState<TutorialTargets>(() => new Map());

	// The tour is remembered as done as soon as it ends, whether it was finished or skipped.
	useEffect(() => {
		if (index !== null) return;
		try {
			Storage.setItemSync(COMPLETED_KEY, 'true');
		} catch {
			/* It just shows again next time. */
		}
	}, [index]);

	const next = useCallback(
		() =>
			setIndex((current) =>
				current === null || current + 1 >= TUTORIAL_STEPS.length ? null : current + 1,
			),
		[],
	);
	// A tapped step with `settleMs` lets what the tap did play out, with the tour out of the way, before the next
	// step comes in. `settling` keeps the step showing, with its outline still, for that long, and the refs let `tapped` see where the tour is.
	const [settling, setSettling] = useState(false);
	const indexRef = useRef(index);
	const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => {
		indexRef.current = index;
	}, [index]);
	useEffect(() => () => clearTimeout(settleTimer.current), []);
	const stopSettling = useCallback(() => {
		clearTimeout(settleTimer.current);
		settleTimer.current = undefined;
		setSettling(false);
	}, []);
	const finish = useCallback(() => {
		stopSettling();
		setIndex(null);
	}, [stopSettling]);
	const restart = useCallback(() => {
		stopSettling();
		setIndex(0);
	}, [stopSettling]);

	const register = useCallback<TutorialApi['register']>(
		(id, view, scroller) => {
			if (view) targets.set(id, { view, scroller });
			else targets.delete(id);
		},
		[targets],
	);
	const tapped = useCallback<TutorialApi['tapped']>((id) => {
		const current = indexRef.current;
		// A tap while the last one is still playing out is just a tap on the app.
		if (current === null || settleTimer.current !== undefined) return;
		const step = TUTORIAL_STEPS[current];
		if (step.advance !== 'tap' || step.target !== id) return;
		if (!step.settleMs) {
			setIndex(current + 1 >= TUTORIAL_STEPS.length ? null : current + 1);
			return;
		}
		setSettling(true);
		settleTimer.current = setTimeout(() => {
			settleTimer.current = undefined;
			setSettling(false);
			setIndex(current + 1 >= TUTORIAL_STEPS.length ? null : current + 1);
		}, step.settleMs);
	}, []);
	const api = useMemo<TutorialApi>(
		() => ({ active: index !== null, register, tapped, restart }),
		[index, register, tapped, restart],
	);

	return (
		<TutorialContext.Provider value={api}>
			<View style={{ flex: 1 }}>
				{children}
				{askingName && <NameScreen onDone={() => setAskingName(false)} />}
				{index !== null && !askingName && (
					<TutorialOverlay
						step={TUTORIAL_STEPS[index]}
						index={index}
						total={TUTORIAL_STEPS.length}
						targets={targets}
						onNext={next}
						settling={settling}
						onFinish={finish}
					/>
				)}
			</View>
		</TutorialContext.Provider>
	);
}
