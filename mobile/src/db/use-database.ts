import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';

import migrations from '../../drizzle/migrations';
import { db } from './client';
import { validateMigrationBundle } from './migration-bundle';

const migrationBundle = validateMigrationBundle(migrations);

// Applies pending migrations. The app starts empty: courses come from the syllabi the user uploads, and the one
// row of settings is created by the migration that adds its table.
export function useDatabase() {
	const { success, error } = useMigrations(db, migrationBundle);
	return { ready: success, error };
}
