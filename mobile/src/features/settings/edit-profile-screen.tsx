import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { AppCard } from '@/components/ui/app-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { goBackOr, PageHeader } from '@/components/ui/page-header';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { SyllaColors } from '@/constants/theme';
import { useSettings } from '@/db/hooks';
import { type Settings } from '@/db/queries';
import { updateSettings } from '@/domain/commands';
import { EMAIL, orNull } from '@/lib/input';

export function EditProfileScreen() {
	const settings = useSettings();
	return (
		<Screen>
			<PageHeader
				parent="SETTINGS"
				backLabel="Back to settings"
				onBack={() => goBackOr('/settings')}
				title="Edit your profile."
				description="A few details to make your semester feel like yours. Changes are saved as you make them."
			/>
			{settings && <ProfileForm settings={settings} />}
		</Screen>
	);
}

function store(draft: ProfileDraft, saved: { current: string }) {
	const values = profileValues(draft);
	const key = JSON.stringify(values);
	if (key === saved.current) return;
	updateSettings(values);
	saved.current = key;
}

// How long after the last keystroke the profile is saved.
const SAVE_DELAY_MS = 400;

type ProfileDraft = {
	fullName: string;
	preferredName: string;
	institution: string;
	studentId: string;
	email: string;
};

const emailIsInvalid = (email: string) => email.trim() !== '' && !EMAIL.test(email.trim());

// What to store for a draft. An email that isn't valid yet is left out, so the one saved stays until it is fixed.
function profileValues(draft: ProfileDraft) {
	return {
		fullName: orNull(draft.fullName),
		preferredName: orNull(draft.preferredName),
		institution: orNull(draft.institution),
		studentId: orNull(draft.studentId),
		...(emailIsInvalid(draft.email) ? {} : { email: orNull(draft.email) }),
	};
}

// Starts from the saved profile and writes each change back as it is made: a moment after typing stops, and when
// the screen closes.
function ProfileForm({ settings }: { settings: Settings }) {
	const [draft, setDraft] = useState<ProfileDraft>({
		fullName: settings.fullName ?? '',
		preferredName: settings.preferredName ?? '',
		institution: settings.institution ?? '',
		studentId: settings.studentId ?? '',
		email: settings.email ?? '',
	});
	const latest = useRef(draft);
	// What was last stored, so a change that adds nothing isn't written again.
	const saved = useRef(JSON.stringify(profileValues(draft)));
	const error = emailIsInvalid(draft.email)
		? "Enter a valid email address. It isn't saved until it is."
		: undefined;

	useEffect(() => {
		latest.current = draft;
		const timer = setTimeout(() => store(draft, saved), SAVE_DELAY_MS);
		return () => clearTimeout(timer);
	}, [draft]);

	// Anything typed in the last moment before leaving is saved too.
	useEffect(() => {
		return () => store(latest.current, saved);
	}, []);

	function update(key: keyof ProfileDraft, value: string) {
		setDraft((current) => ({ ...current, [key]: value }));
	}

	return (
		<>
			<View className="gap-3.5">
				<AppText variant="eyebrow" className="text-sylla-blue">
					PERSONAL DETAILS
				</AppText>
				<TextField
					label="Full name"
					value={draft.fullName}
					onChangeText={(text) => update('fullName', text)}
					autoCapitalize="words"
				/>
				<TextField
					label="Preferred name"
					value={draft.preferredName}
					onChangeText={(text) => update('preferredName', text)}
					autoCapitalize="words"
				/>
				<AppText variant="micro" className="text-sylla-muted">
					This is how we'll greet you on Home.
				</AppText>
				<TextField
					label="Institution"
					value={draft.institution}
					onChangeText={(text) => update('institution', text)}
				/>
				<TextField
					label="ID"
					value={draft.studentId}
					onChangeText={(text) => update('studentId', text)}
					autoCapitalize="characters"
					maxLength={40}
				/>
				<TextField
					label="Email address"
					value={draft.email}
					onChangeText={(text) => update('email', text)}
					keyboardType="email-address"
					autoCapitalize="none"
				/>
				{error ? (
					<AppText
						variant="caption"
						className="text-sylla-brown"
						accessibilityLiveRegion="polite"
					>
						{error}
					</AppText>
				) : null}
			</View>
			<AppCard className="flex-row items-center border-sylla-paleBlue bg-sylla-paleBlue">
				<AppIcon name="shieldCheck" size={18} tintColor={SyllaColors.blue} />
				<AppText variant="caption" className="min-w-0 flex-1 text-sylla-blue">
					Your profile is just for you. Updating it won't change your syllabi, courses, or
					calendar.
				</AppText>
			</AppCard>
		</>
	);
}
