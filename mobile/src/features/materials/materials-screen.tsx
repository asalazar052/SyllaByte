import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { TabHeader } from '@/components/ui/tab-header';
import { useCurrentSemester } from '@/db/hooks';
import { savedMaterialsQuery } from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { useSearch } from '@/hooks/use-search';
import { useTutorialTarget } from '@/hooks/use-tutorial';
import { normalizeSearch } from '@/lib/input';
import { plural } from '@/lib/plural';

import { type MaterialKind, materialKind } from './material-kind';
import { MaterialList } from './material-list';

export function MaterialsScreen() {
	const semester = useCurrentSemester();
	const { data: materials } = useQuery(savedMaterialsQuery(undefined, semester?.id ?? 0), [
		semester?.id,
	]);
	const search = useSearch();
	// The first-time tour points at the summary card and the type filters.
	const summaryTarget = useTutorialTarget('materials-summary');
	const filtersTarget = useTutorialTarget('materials-filters');
	const [kind, setKind] = useState<MaterialKind | 'all'>('all');

	const normalized = normalizeSearch(search.query);
	const searched = materials.filter(({ item, course }) =>
		`${course.code} ${course.title} ${item.title} ${item.details ?? ''}`
			.toLowerCase()
			.includes(normalized),
	);
	const visible = searched.filter(({ item }) => kind === 'all' || materialKind(item) === kind);
	const books = visible.filter(({ item }) => materialKind(item) === 'book');
	const online = visible.filter(({ item }) => materialKind(item) === 'online');
	const onlineCount = materials.filter(({ item }) => materialKind(item) === 'online').length;
	const courseCount = new Set(materials.map(({ course }) => course.id)).size;

	return (
		<Screen>
			<TabHeader
				eyebrow={`${(semester?.name ?? '').toUpperCase()} / MATERIALS`}
				title="Your reading, gathered."
				action={{
					icon: 'search',
					label: search.open ? 'Close search' : 'Search materials',
					expanded: search.open,
					onPress: search.toggle,
				}}
			/>

			<SearchBar
				search={search}
				placeholder="Search by title or course"
				label="Search materials by title or course"
			/>

			<View
				ref={summaryTarget}
				className="flex-row items-center gap-3 rounded-2xl bg-[#E9EFF4] p-[15px]"
			>
				<AppIcon name="materials" size={24} />
				<View className="min-w-0 flex-1 gap-1">
					<AppText className="font-inter-semibold text-[13px]">
						Found in your syllabi
					</AppText>
					<AppText className="text-[11px] text-sylla-blue">
						{materials.length - onlineCount} books / readings ·{' '}
						{plural(onlineCount, 'online resource')} · {plural(courseCount, 'course')}
					</AppText>
				</View>
			</View>

			<View
				ref={filtersTarget}
				accessibilityRole="tablist"
				accessibilityLabel="Material type"
				className="flex-row flex-wrap gap-2"
			>
				{(
					[
						{ value: 'all', label: 'All materials' },
						{ value: 'book', label: 'Books & readings' },
						{ value: 'online', label: 'Online' },
					] as const
				).map((option) => (
					<Pressable
						key={option.value}
						accessibilityRole="tab"
						accessibilityState={{ selected: kind === option.value }}
						onPress={() => setKind(option.value)}
						className={`min-h-11 justify-center rounded-full border px-4 ${kind === option.value ? 'border-sylla-navy bg-sylla-navy' : 'border-sylla-border bg-sylla-surface'}`}
					>
						<AppText
							variant="action"
							className={kind === option.value ? 'text-white' : 'text-sylla-navy'}
						>
							{option.label}
						</AppText>
					</Pressable>
				))}
			</View>
			{books.length > 0 && (
				<View className="gap-2.5">
					<View className="flex-row items-center justify-between gap-2">
						<AppText variant="section" accessibilityRole="header">
							On your bookshelf
						</AppText>
						<AppText variant="action" className="text-sylla-blue">
							{plural(books.length, 'item')}
						</AppText>
					</View>
					<MaterialList materials={books} linkToCourse />
				</View>
			)}
			{online.length > 0 && (
				<View className="gap-2.5">
					<AppText variant="section" accessibilityRole="header">
						Beyond the bookshelf
					</AppText>
					<MaterialList materials={online} linkToCourse />
				</View>
			)}
			{visible.length === 0 && (
				<AppCard>
					<AppText variant="heading">
						{materials.length ? 'No matching materials' : 'No saved materials yet'}
					</AppText>
					<AppText className="text-sylla-muted">
						{materials.length
							? 'Try another search or material filter.'
							: 'Review and add a syllabus to see its materials here.'}
					</AppText>
				</AppCard>
			)}

			<AppText className="text-[10px] leading-[15px] text-sylla-muted">
				Always confirm editions before buying.
			</AppText>
		</Screen>
	);
}
