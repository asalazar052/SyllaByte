import { useEffect, useRef, useState } from 'react';

// How long after the last keystroke the text is saved.
const SAVE_DELAY_MS = 400;

type Saved = { current: string };
type Save = (value: string) => string | undefined;

// Saves text if it is new and not blank. Returns what to tell the user when it wasn't saved.
function store(text: string, saved: Saved, save: Save, blank: string) {
	const trimmed = text.trim();
	if (!trimmed) return blank;
	if (trimmed === saved.current) return undefined;
	const problem = save(trimmed);
	if (problem === undefined) saved.current = trimmed;
	return problem;
}

// Text in a box that saves as it is typed, like the icon and color choices do: a moment after typing stops, and
// when the screen closes. Blank text is never saved, so leaving the box blank keeps the old value, and `blank`
// is what the user is told. `save` stores a value and returns what to tell the user if it couldn't.
export function useAutosavedText({
	initial,
	blank,
	save,
}: {
	initial: string;
	blank: string;
	save: Save;
}) {
	const [value, setValue] = useState(initial);
	const [error, setError] = useState<string>();
	const saved = useRef(initial);
	const latest = useRef(value);
	const saver = useRef(save);

	useEffect(() => {
		saver.current = save;
	});

	useEffect(() => {
		latest.current = value;
		const timer = setTimeout(
			() => setError(store(value, saved, saver.current, blank)),
			SAVE_DELAY_MS,
		);
		return () => clearTimeout(timer);
	}, [value, blank]);

	// Anything typed in the last moment before leaving is saved too.
	useEffect(() => {
		return () => {
			store(latest.current, saved, saver.current, blank);
		};
	}, [blank]);

	return { value, setValue, error };
}
