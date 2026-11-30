import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import type { ExtractionSource } from '@/domain/course-draft';

export function SourceNote({ source, reason }: { source?: ExtractionSource; reason?: string }) {
	if (!source && !reason) return null;
	return (
		<View className="gap-1">
			{reason && (
				<AppText variant="caption" className="text-sylla-brown">
					{reason}
				</AppText>
			)}
			{source && (
				<AppText variant="caption" className="text-sylla-muted">
					Page {source.page} · {source.text}
				</AppText>
			)}
		</View>
	);
}
