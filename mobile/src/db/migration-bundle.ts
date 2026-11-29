type Bundle = {
	journal: { entries: { idx: number; tag: string }[] };
	migrations: Record<string, string>;
};

// Babel inlines SQL. A running Metro process can retain a generated scaffold until its cache is cleared.
export function validateMigrationBundle<T extends Bundle>(bundle: T): T {
	for (const entry of bundle.journal.entries) {
		const sql = bundle.migrations[`m${String(entry.idx).padStart(4, '0')}`];
		const executable = sql
			?.replace(/\/\*[\s\S]*?\*\//g, '')
			.replace(/--[^\n\r]*/g, '')
			.replace(/[\s;]/g, '');
		if (!executable) {
			throw new Error(
				`Migration ${entry.tag} is missing executable SQL. Stop the Expo server and run npx expo start --dev-client --lan --clear, then reopen SyllaByte. Your saved data does not need to be reset.`,
			);
		}
	}
	return bundle;
}
