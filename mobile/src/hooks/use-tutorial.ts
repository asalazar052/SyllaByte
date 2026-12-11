import { type ComponentRef, createContext, useCallback, useContext } from 'react';
import type { View } from 'react-native';

// What a ref to a View holds.
export type TutorialView = ComponentRef<typeof View>;

// What the tour can ask of the scroll view an element sits in, so it can bring the element into view.
export type TutorialScroller = {
	// The scroll view's visible area in window coordinates, or undefined if it isn't on screen.
	viewport: () => Promise<{ y: number; height: number } | undefined>;
	scrollBy: (distance: number) => void;
};

// Provided by Screen, so anything inside it can be scrolled to without the tour knowing about the screen.
export const TutorialScrollContext = createContext<TutorialScroller | null>(null);

export type TutorialApi = {
	// Whether the first-time tour is running, for the few places that behave differently during it.
	active: boolean;
	// Makes an element findable by the tour. `view` is null when the element goes away.
	register: (id: string, view: TutorialView | null, scroller: TutorialScroller | null) => void;
	// Tells the tour the element was tapped. It moves on if it was waiting for that tap.
	tapped: (id: string) => void;
	// Starts the tour again from its first step. The caller takes the user to Home first.
	restart: () => void;
};

// Used outside the tour's provider, and while it isn't running: nothing is registered and nothing happens.
const idle: TutorialApi = { active: false, register() {}, tapped() {}, restart() {} };

export const TutorialContext = createContext<TutorialApi>(idle);

export function useTutorialRestart() {
	return useContext(TutorialContext).restart;
}

export function useTutorialActive() {
	return useContext(TutorialContext).active;
}

// A ref for the element the tour should point at. With no `id` it does nothing, so a component whose target is
// optional can call this every time.
export function useTutorialTarget(id?: string) {
	const { register } = useContext(TutorialContext);
	const scroller = useContext(TutorialScrollContext);
	return useCallback(
		(view: TutorialView | null) => {
			if (id) register(id, view, scroller);
		},
		[id, register, scroller],
	);
}

// Call the returned function when the element is tapped, so a tour step waiting for that tap can move on.
export function useTutorialTap(id?: string) {
	const { tapped } = useContext(TutorialContext);
	return useCallback(() => {
		if (id) tapped(id);
	}, [id, tapped]);
}
