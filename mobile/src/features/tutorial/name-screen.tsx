import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { SyllaColors } from '@/constants/theme';
import { useSettings } from '@/db/hooks';
import { updateSettings } from '@/domain/commands';
import { useNow } from '@/hooks/use-now';
import { greeting } from '@/lib/greeting';
import { orNull } from '@/lib/input';

const NAME_MAX_LENGTH = 40;

// A plain screen over the app that greets the user the way Home does and asks what to call them, before the
// tour begins.
export function NameScreen({ onDone }: { onDone: () => void }) {
	const settings = useSettings();
	// Home is still loading its settings for a moment, and the box starts from whatever is saved.
	return (
		<View
			style={[StyleSheet.absoluteFill, { zIndex: 200, elevation: 200 }]}
			className="bg-sylla-background"
		>
			{settings ? <NameForm initial={settings.preferredName ?? ''} onDone={onDone} /> : null}
		</View>
	);
}

function NameForm({ initial, onDone }: { initial: string; onDone: () => void }) {
	const insets = useSafeAreaInsets();
	const now = useNow();
	const [name, setName] = useState(initial);

	function submit() {
		updateSettings({ preferredName: orNull(name) });
		onDone();
	}

	return (
		<KeyboardAvoidingView
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}
			style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}
		>
			{/* Everything sits together in the middle of the screen, so the button is never far from the box. */}
			<View className="w-full max-w-xl flex-1 justify-center gap-6 self-center px-6">
				{/* 'Morning, ____': the blank is the text box. It drops under the greeting on a narrow screen. */}
				<View
					accessibilityRole="header"
					className="flex-row flex-wrap items-end justify-center gap-x-2"
				>
					<AppText variant="title">{greeting(now.getHours())},</AppText>
					<TextInput
						accessibilityLabel="Preferred name"
						value={name}
						onChangeText={setName}
						autoFocus
						autoCorrect={false}
						autoCapitalize="words"
						autoComplete="given-name"
						maxLength={NAME_MAX_LENGTH}
						returnKeyType="done"
						onSubmitEditing={submit}
						selectionColor={SyllaColors.blue}
						className="w-[200px] border-b-2 border-sylla-navy p-0 pb-0.5 text-center font-inter text-3xl text-sylla-navy"
					/>
				</View>
				<AppText className="text-center text-sylla-muted">
					What should we call you? You can change this any time in Settings.
				</AppText>
				<AppButton label="Continue" onPress={submit} />
			</View>
		</KeyboardAvoidingView>
	);
}
