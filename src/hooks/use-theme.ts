/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { useMobileTheme } from '@/lib/theme-context';

export function useTheme() {
  const { colors } = useMobileTheme();
  return {
    text: colors.ink,
    background: colors.background,
    backgroundElement: colors.card,
    backgroundSelected: colors.selected,
    textSecondary: colors.muted,
    primary: colors.primary,
  };
}
