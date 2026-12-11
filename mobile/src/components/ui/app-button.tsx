import type { ComponentRef, Ref } from 'react';
import { Pressable, type View } from 'react-native';
import { twMerge } from 'tailwind-merge';

import { AppIcon, type AppIconName } from './app-icon';
import { AppText } from './app-text';

export function AppButton({
	label,
	onPress,
	icon,
	disabled = false,
	variant = 'primary',
	ref,
}: {
	label: string;
	onPress: () => void;
	icon?: AppIconName;
	disabled?: boolean;
	variant?: 'primary' | 'secondary' | 'tertiary';
	ref?: Ref<ComponentRef<typeof View>>;
}) {
	return (
		<Pressable
			ref={ref}
			accessibilityRole="button"
			accessibilityState={{ disabled }}
			disabled={disabled}
			style={disabled ? { opacity: 0.5 } : undefined}
			onPress={onPress}
			className={twMerge(
				'min-h-12 flex-row items-center justify-center gap-2.5 rounded-small p-3.5 active:opacity-75',
				variant === 'primary'
					? 'bg-sylla-navy'
					: variant === 'secondary'
						? 'border border-sylla-blue bg-sylla-surface'
						: 'bg-transparent',
			)}
		>
			{icon && <AppIcon name={icon} size={18} />}
			<AppText
				variant="label"
				className={
					variant === 'primary'
						? 'text-white'
						: variant === 'secondary'
							? 'text-sylla-blue'
							: 'text-sylla-muted'
				}
			>
				{label}
			</AppText>
		</Pressable>
	);
}
