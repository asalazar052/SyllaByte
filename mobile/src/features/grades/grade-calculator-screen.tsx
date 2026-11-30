import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Pressable, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { InfoDialog } from '@/components/ui/info-dialog';
import { PageHeader } from '@/components/ui/page-header';
import { Screen } from '@/components/ui/screen';
import {
	courseQuery,
	courseSyllabusQuery,
	gradingCategoriesQuery,
	gradingSchemeQuery,
} from '@/db/queries';
import { useQuery } from '@/db/use-query';
import { saveGradeTarget, saveGrading } from '@/domain/commands';
import { parseGrading } from '@/domain/extraction/grading';
import { canPlanLastCategory, type GradingDraft, gradingProblem } from '@/domain/grades/grade-math';
import { gradingDraft } from '@/domain/grades/grading-draft';
import { readPdf } from '@/features/pdf-reader';
import { useStoredState } from '@/hooks/use-stored-state';
import { resolveSyllabus } from '@/lib/syllabus-storage';

import { GradeSummary } from './grade-summary';
import { GradingEditor } from './grading-editor';
import { ScoreRow } from './score-row';
import { TargetGradePlanner } from './target-grade-planner';

// Where the device remembers that the calculator's help has been shown.
const HELP_SEEN_KEY = 'gradeCalculatorHelpSeen';

export function GradeCalculatorScreen() {
	const { id: routeId } = useLocalSearchParams<{ id: string }>();
	const id = Number.isSafeInteger(Number(routeId)) && Number(routeId) > 0 ? Number(routeId) : 0;
	return <Calculator key={id} id={id} />;
}

function Calculator({ id }: { id: number }) {
	const { data: course, updatedAt } = useQuery(courseQuery(id), [id]);
	const { data: categories, updatedAt: categoriesAt } = useQuery(gradingCategoriesQuery(id), [
		id,
	]);
	const { data: schemes } = useQuery(gradingSchemeQuery(id), [id]);
	const { data: syllabus } = useQuery(courseSyllabusQuery(id), [id]);
	const [draft, setDraft] = useState<GradingDraft | null>(null);
	const [invalid, setInvalid] = useState<Record<number, boolean>>({});
	const [dirty, setDirty] = useState<Record<number, boolean>>({});
	// The help opens by itself only on the first time anyone opens a calculator.
	const [helpSeen, setHelpSeen] = useStoredState(
		HELP_SEEN_KEY,
		false,
		(stored) => stored === true,
	);
	const [help, setHelp] = useState(!helpSeen);
	useEffect(() => {
		if (!helpSeen) setHelpSeen(true);
	}, [helpSeen, setHelpSeen]);
	const [reading, setReading] = useState(false);
	const [error, setError] = useState<string>();
	const [target, setTarget] = useState<number | null>(null);
	const controller = useRef<AbortController | null>(null);
	const scoreCommits = useRef(new Map<number, () => boolean>());
	const registerCommit = useCallback((categoryId: number, commit: (() => boolean) | null) => {
		if (commit) scoreCommits.current.set(categoryId, commit);
		else scoreCommits.current.delete(categoryId);
	}, []);
	function commitScores() {
		// Snapshot the callbacks before saving: live queries may rerender the rows.
		const committed = [...scoreCommits.current.values()].map((commit) => commit());
		if (committed.some((success) => !success)) {
			setError(
				'Some points could not be saved. Correct the fields above or retry before continuing.',
			);
			return false;
		}
		setDirty({});
		setError(undefined);
		return true;
	}
	// Protect native back gestures and Android back as well as the on-screen buttons.
	const disablePrevention = usePreventRemove(Object.values(dirty).some(Boolean), ({ repeat }) => {
		if (!commitScores()) return;
		Keyboard.dismiss();
		repeat();
	});
	function leaveCalculator() {
		if (!commitScores()) return;
		Keyboard.dismiss();
		disablePrevention();
		router.dismissTo({ pathname: '/courses/[id]', params: { id } });
	}
	useEffect(() => {
		const listener = AppState.addEventListener('change', (state) => {
			if (state !== 'active') controller.current?.abort();
		});
		return () => {
			controller.current?.abort();
			controller.current = null;
			listener.remove();
		};
	}, [id]);
	async function readWeights() {
		if (!syllabus?.storagePath || reading) return;
		const job = new AbortController();
		controller.current = job;
		setReading(true);
		setError(undefined);
		try {
			const { uri } = await resolveSyllabus(syllabus.storagePath);
			if (job.signal.aborted) return;
			const document = await readPdf(uri, { signal: job.signal });
			if (job.signal.aborted) return;
			setDraft(parseGrading(document));
		} catch (e) {
			if (!job.signal.aborted)
				setError(
					e instanceof Error
						? e.message
						: 'Could not read this syllabus. You can add categories manually.',
				);
		} finally {
			if (controller.current === job) {
				setReading(false);
				controller.current = null;
			}
		}
	}
	const saved = gradingDraft(categories, schemes[0]?.notes ?? []);
	const problem = gradingProblem(saved);
	return (
		<Screen>
			<InfoDialog visible={help} title="How it works" onClose={() => setHelp(false)}>
				<AppText>
					Add quizzes, assignments, and other entries under each category. We total their
					earned and possible points, then multiply each category percentage by its
					syllabus weight, then divide by the total weight of categories with scores.
					Blank categories are excluded; zero earned points counts. If just one category
					has no scores yet, we'll also show what you need to earn in it to reach your
					target grade for the course.
				</AppText>
				<AppText variant="caption">
					This is a running estimate. Category averages can change as more work is graded.
					Apply dropped scores, penalties, or replacement rules to the points you enter.
				</AppText>
			</InfoDialog>
			<PageHeader
				parent={`${course?.code ?? 'COURSE'} / GRADE CALCULATOR`}
				backLabel="Back to course"
				onBack={leaveCalculator}
				title="Know where you stand."
				accessory={
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="How the grade calculator works"
						onPress={() => setHelp(true)}
						className="min-h-11 min-w-11 items-center justify-center"
					>
						<AppIcon name="circleHelp" size={21} />
					</Pressable>
				}
			/>
			{updatedAt === undefined || categoriesAt === undefined ? (
				<AppText>Loading calculator…</AppText>
			) : !course ? (
				<AppText>This course could not be found.</AppText>
			) : (
				<>
					<GradeSummary
						title={course.title}
						entries={categories}
						invalid={Object.values(invalid).some(Boolean)}
					/>
					{draft ? (
						<AppCard>
							<AppText variant="heading">
								{categories.length
									? 'Edit grading weights'
									: 'Set up your calculator'}
							</AppText>
							<AppText variant="caption" className="text-sylla-muted">
								Changing a weight keeps its points. Removing a category removes its
								saved points when you save.
							</AppText>
							<GradingEditor value={draft} onChange={setDraft} />
							<AppButton
								label="Save grading setup"
								onPress={() => {
									try {
										saveGrading(id, draft);
										setDraft(null);
										setInvalid({});
										setError(undefined);
									} catch (e) {
										setError(
											e instanceof Error
												? e.message
												: 'Could not save grading setup.',
										);
									}
								}}
							/>
							<AppButton
								label="Cancel"
								variant="tertiary"
								onPress={() => {
									setDraft(null);
									setError(undefined);
								}}
							/>
						</AppCard>
					) : (
						<>
							<View className="flex-row items-center justify-between gap-3">
								<AppText variant="section">Your scores</AppText>
								<Pressable
									accessibilityRole="button"
									onPress={() => {
										if (!commitScores()) return;
										Keyboard.dismiss();
										setDraft(saved);
										setInvalid({});
										setError(undefined);
									}}
									className="min-h-11 justify-center px-2"
									disabled={reading}
								>
									<AppText variant="action" className="text-sylla-blue">
										{categories.length ? 'Edit weights' : 'Add categories'}
									</AppText>
								</Pressable>
							</View>
							{categories.length ? (
								<AppCard className="gap-4">
									{categories.map((category) => (
										<ScoreRow
											key={category.id}
											category={category}
											registerCommit={registerCommit}
											onDirty={(key, value) =>
												setDirty((current) => ({
													...current,
													[key]: value,
												}))
											}
											onInvalid={(key, value) =>
												setInvalid((current) => ({
													...current,
													[key]: value,
												}))
											}
										/>
									))}

									<AppText variant="caption" className="text-sylla-muted">
										Points save automatically when you finish a field or go
										back.
									</AppText>
								</AppCard>
							) : (
								<AppCard>
									<AppText variant="heading">
										Get weights from your syllabus
									</AppText>
									<AppText>
										Read your saved syllabus to fill in the categories and
										weights, or add them manually.
									</AppText>
									{syllabus?.storagePath ? (
										<AppButton
											disabled={reading}
											label={
												reading
													? 'Reading syllabus…'
													: 'Read weights from syllabus'
											}
											onPress={() => void readWeights()}
										/>
									) : (
										<AppText variant="caption" className="text-sylla-muted">
											No saved PDF is available for this course. Use Add
											categories to set up weights.
										</AppText>
									)}
								</AppCard>
							)}
							{categories.length > 0 && (
								<AppText
									variant="caption"
									className={problem ? 'text-sylla-brown' : 'text-sylla-muted'}
								>
									{problem ??
										`${categories.every((c) => c.sourceText && !c.edited) ? 'Weights from your syllabus' : 'Custom or edited weights'} · Total 100%`}
								</AppText>
							)}
							{saved.notes.map((note, i) => (
								<AppText key={i} variant="caption" className="text-sylla-brown">
									{note}
								</AppText>
							))}
							{canPlanLastCategory(categories) && (
								<TargetGradePlanner
									entries={categories}
									target={target ?? schemes[0]?.target ?? 9000}
									pending={Object.values(dirty).some(Boolean)}
									invalid={Object.values(invalid).some(Boolean)}
									onChange={(value) => {
										saveGradeTarget(id, value);
										setTarget(value);
									}}
								/>
							)}
						</>
					)}
					{error && (
						<AppText accessibilityRole="alert" className="text-sylla-brown">
							{error}
						</AppText>
					)}
					<AppText variant="caption" className="text-sylla-muted">
						Estimates use your category weights and entered points. Instructor rounding
						and special grading rules are not applied automatically.
					</AppText>
				</>
			)}
		</Screen>
	);
}
