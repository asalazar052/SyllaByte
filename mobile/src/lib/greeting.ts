// 'Morning', 'Afternoon' or 'Evening' for an hour of the day (0 to 23).
export function greeting(hour: number) {
	return hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
}

// The greeting as a title: 'Morning, Sam.', or just 'Morning.' without a name. Only the first word of the name is used.
export function greetingTitle(hour: number, name: string | null | undefined) {
	const first = name?.trim().split(/\s+/)[0];
	return `${greeting(hour)}${first ? `, ${first}.` : '.'}`;
}
