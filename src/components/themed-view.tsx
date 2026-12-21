import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useMobileTheme } from '@/lib/theme-context';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();
  const { colorScheme } = useMobileTheme();
  const backgroundColor = colorScheme === 'dark'
    ? darkColor ?? theme[type ?? 'background']
    : lightColor ?? theme[type ?? 'background'];

  return <View style={[{ backgroundColor }, style]} {...otherProps} />;
}
