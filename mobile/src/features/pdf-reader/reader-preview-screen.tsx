import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { useSyllabusPicker } from '@/features/upload/syllabus-picker';

import { readerAvailable, readPdf } from './reader';
import { readerError } from './reader-core';
import { type PdfPageResult, type ReaderProgress } from './types';

export function ReaderPreviewScreen() {
	const { file } = useSyllabusPicker();
	const [pages, setPages] = useState<PdfPageResult[]>([]);
	const [selectedPage, setSelectedPage] = useState(1);
	const [pageCount, setPageCount] = useState(0);
	const [progress, setProgress] = useState<ReaderProgress | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [warnings, setWarnings] = useState<string[]>([]);
	const [elapsed, setElapsed] = useState<number | null>(null);
	const active = useRef<AbortController | null>(null);
	const focused = useRef(false);
	const uri = file?.uri;

	useFocusEffect(
		useCallback(() => {
			focused.current = true;
			const subscription = AppState.addEventListener('change', (state) => {
				if (state !== 'active') active.current?.abort();
			});
			return () => {
				focused.current = false;
				active.current?.abort();
				subscription.remove();
			};
		}, []),
	);

	async function start(forceOcrPage?: number) {
		if (!uri || busy || AppState.currentState !== 'active') return;
		active.current?.abort();
		const controller = new AbortController();
		active.current = controller;
		const current = () => focused.current && active.current === controller;
		setBusy(true);
		setError(null);
		setWarnings([]);
		setElapsed(null);
		if (!forceOcrPage) {
			setPages([]);
			setSelectedPage(1);
			setPageCount(0);
		}
		try {
			const result = await readPdf(uri, {
				signal: controller.signal,
				forceOcrPage,
				onProgress(value) {
					if (!current() || controller.signal.aborted) return;
					setProgress(value);
					setPageCount(value.pageCount);
				},
				onPage(page) {
					if (!current() || controller.signal.aborted) return;
					setPages((previous) =>
						[...previous.filter((item) => item.page !== page.page), page].sort(
							(a, b) => a.page - b.page,
						),
					);
				},
			});
			if (!current() || controller.signal.aborted) return;
			setElapsed(result.elapsedMs);
			setWarnings(result.warnings);
		} catch (cause) {
			if (current()) setError(readerError(cause).message);
		} finally {
			// Clear job state even if focus was lost, so returning to the mounted preview can retry.
			if (active.current === controller) {
				active.current = null;
				setBusy(false);
				setProgress(null);
			}
		}
	}

	const page = pages.find((item) => item.page === selectedPage);
	return (
		<Screen grabber>
			<AppText variant="eyebrow" className="text-sylla-blue">
				DEVELOPMENT / PDF READER
			</AppText>
			<AppText variant="title" accessibilityRole="header">
				Read syllabus text
			</AppText>
			<AppText>{file?.name ?? 'Choose a PDF on the upload screen first.'}</AppText>
			<AppText variant="caption">
				Local text and OCR preview. Reading order is best effort; tables are not
				reconstructed.
			</AppText>
			{!readerAvailable && (
				<AppText accessibilityRole="alert">
					Install a new iOS or Android development build to use the PDF reader.
				</AppText>
			)}
			<AppButton
				label={pages.length ? 'Read PDF again' : 'Read PDF'}
				disabled={!uri || !readerAvailable || busy}
				onPress={() => void start()}
			/>
			{busy && <AppButton label="Cancel reading" onPress={() => active.current?.abort()} />}
			{progress && (
				<AppText accessibilityLiveRegion="polite">
					{progress.stage === 'opening'
						? 'Opening PDF…'
						: `Page ${progress.page} of ${progress.pageCount} · ${progress.stage === 'ocr' ? 'Recognizing image text' : 'Reading embedded text'}…`}
				</AppText>
			)}
			{error && <AppText accessibilityRole="alert">{error}</AppText>}
			{warnings.map((warning) => (
				<AppText key={warning} accessibilityRole="alert">
					{warning}
				</AppText>
			))}
			{elapsed !== null && (
				<AppText variant="caption">
					Completed in {(elapsed / 1000).toFixed(2)} s · {pageCount} pages
				</AppText>
			)}
			{pages.length > 0 && (
				<>
					<View className="flex-row items-center justify-between gap-3">
						<AppButton
							label="Previous"
							disabled={selectedPage <= 1}
							onPress={() => setSelectedPage((value) => value - 1)}
						/>
						<AppText>
							Page {selectedPage} / {pageCount}
						</AppText>
						<AppButton
							label="Next"
							disabled={selectedPage >= pageCount}
							onPress={() => setSelectedPage((value) => value + 1)}
						/>
					</View>
					{page ? (
						<AppCard key={`${page.page}-${page.method}-${page.elapsedMs}`}>
							<AppText variant="label">
								{page.method} · {page.status} · {page.spans.length} spans
							</AppText>
							<AppText variant="caption">
								{page.width} × {page.height} pt ·{' '}
								{(page.elapsedMs / 1000).toFixed(2)} s
							</AppText>
							{page.warnings.map((warning) => (
								<AppText key={warning}>{warning}</AppText>
							))}
							<AppText selectable>
								{page.text ||
									(page.status === 'failed'
										? 'This page could not be read.'
										: 'No text recognized on this page.')}
							</AppText>
							<AppButton
								label="Force OCR on this page"
								disabled={busy || !readerAvailable}
								onPress={() => void start(selectedPage)}
							/>
						</AppCard>
					) : (
						<AppText>This page has not been read yet.</AppText>
					)}
				</>
			)}
			<AppButton
				label="Back to upload"
				onPress={() => {
					active.current?.abort();
					if (router.canGoBack()) router.back();
					else router.replace('/upload');
				}}
			/>
		</Screen>
	);
}
