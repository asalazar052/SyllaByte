export type ScoreEntry = {
	id: string;
	name: string;
	earned: number | null;
	possible: number | null;
};

export function entryTotals(entries: ScoreEntry[]) {
	const complete = entries.filter((entry) => entry.earned !== null && entry.possible !== null);
	return complete.length
		? {
				earned: complete.reduce((sum, entry) => sum + entry.earned!, 0),
				possible: complete.reduce((sum, entry) => sum + entry.possible!, 0),
			}
		: { earned: null, possible: null };
}
