import { Redirect } from 'expo-router';

import { ReaderPreviewScreen } from '@/features/pdf-reader/reader-preview-screen';

export default function ReaderPreview() {
	if (!__DEV__) return <Redirect href="/courses" />;
	return <ReaderPreviewScreen />;
}
