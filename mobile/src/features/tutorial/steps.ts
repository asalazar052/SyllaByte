// The first-time tour, one step after another. A step either waits for the user to tap what it points at, so
// the tap really does what it normally would, or for "Next".
export type TutorialStep = {
	id: string;
	// The tab the step is on. The spotlight waits until that tab is showing.
	path: '/home' | '/calendar' | '/materials' | '/courses';
	// What the step points at (see `useTutorialTarget`). Without one, the step is a card in the middle of the screen.
	target?: string;
	title: string;
	body: string;
	// 'tap' moves on when `target` is tapped. 'next' moves on from a button.
	advance: 'tap' | 'next';
	nextLabel?: string;
	// For a step that waits for a tap: how long to let what the tap did play out, with the tour hidden, before
	// moving on. Without it the next step comes in at once.
	settleMs?: number;
	// A button that ends the tour here, for a step whose tap would otherwise be the only way forward.
	finishLabel?: string;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
	{
		id: 'welcome',
		path: '/home',
		title: 'Welcome to SyllaByte',
		body: "Let's take a quick look around. It only takes a minute.",
		advance: 'next',
		nextLabel: 'Start the tour',
	},
	{
		id: 'home-quip',
		path: '/home',
		target: 'home-quip',
		title: 'Tap for a new line',
		body: 'This card keeps an eye on your week. Tap the top of it and it has something new to say.',
		advance: 'tap',
		// Long enough for the old line to be deleted and the new one typed out.
		settleMs: 2000,
	},
	{
		id: 'home-stats',
		path: '/home',
		target: 'home-stats',
		title: 'Tap to spin the numbers',
		body: 'These count your courses and what is due this week. Tap them and the numbers spin.',
		advance: 'tap',
		// Long enough for the reels to spin and land.
		settleMs: 1500,
	},
	{
		id: 'to-calendar',
		path: '/home',
		target: 'tab-calendar',
		title: 'Next up: Calendar',
		body: 'Tap Calendar to see where everything lands.',
		advance: 'tap',
	},
	{
		id: 'calendar-grid',
		path: '/calendar',
		target: 'calendar-grid',
		title: 'Your month at a glance',
		body: 'Markers show what is due each day. Tap a day to see its items listed below the calendar.',
		advance: 'next',
	},
	{
		id: 'calendar-nav',
		path: '/calendar',
		target: 'calendar-nav',
		title: 'Move through time',
		body: 'Flip between months, or jump back to today.',
		advance: 'next',
	},
	{
		id: 'calendar-legend',
		path: '/calendar',
		target: 'calendar-legend',
		title: 'Show what matters',
		body: 'Tap a type to hide or show it. Tap it twice quickly to see only that type.',
		advance: 'next',
	},
	{
		id: 'calendar-add',
		path: '/calendar',
		target: 'calendar-add',
		title: 'Add your own events',
		body: 'This button lets you add an event of your own.',
		advance: 'next',
	},
	{
		id: 'to-materials',
		path: '/calendar',
		target: 'tab-materials',
		title: 'Next up: Materials',
		body: 'Tap Materials to see what you need to read.',
		advance: 'tap',
	},
	{
		id: 'materials-summary',
		path: '/materials',
		target: 'materials-summary',
		title: 'Your reading, gathered',
		body: 'Books, readings and online resources found in your syllabi collect here.',
		advance: 'next',
	},
	{
		id: 'materials-filters',
		path: '/materials',
		target: 'materials-filters',
		title: 'Narrow it down',
		body: 'Switch between books and online resources, or use search at the top.',
		advance: 'next',
	},
	{
		id: 'to-courses',
		path: '/materials',
		target: 'tab-courses',
		title: 'Last stop: Courses',
		body: 'Tap Courses to see where your classes live.',
		advance: 'tap',
	},
	{
		id: 'courses-summary',
		path: '/courses',
		target: 'courses-summary',
		title: 'Your courses',
		body: 'Every syllabus you upload becomes a course here, with its dates, grades and materials.',
		advance: 'next',
	},
	{
		id: 'courses-upload',
		path: '/courses',
		target: 'courses-upload',
		title: 'Upload your first syllabus',
		body: 'Tap here to choose a PDF. SyllaByte reads it and fills in your courses, calendar and materials.',
		advance: 'tap',
		finishLabel: 'Finish tour',
	},
];
