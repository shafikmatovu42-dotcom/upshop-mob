import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  getThemePreference,
  saveThemePreference,
  type ThemePreference,
} from '@/lib/local-database';

export type AppPalette = {
  ink: string;
  primary: string;
  onPrimary: string;
  accent: string;
  background: string;
  card: string;
  muted: string;
  border: string;
  green: string;
  red: string;
  subtle: string;
  selected: string;
  input: string;
  errorBackground: string;
  successBackground: string;
  warningBackground: string;
};

const palettes: Record<'light' | 'dark', AppPalette> = {
  light: {
    ink: '#172554',
    primary: '#1A237E',
    onPrimary: '#FFFFFF',
    accent: '#F59E0B',
    background: '#F4F6FA',
    card: '#FFFFFF',
    muted: '#64748B',
    border: '#E8ECF3',
    green: '#16A34A',
    red: '#DC2626',
    subtle: '#F8FAFC',
    selected: '#E8EAFE',
    input: '#FFFFFF',
    errorBackground: '#FEF2F2',
    successBackground: '#F0FDF4',
    warningBackground: '#FEF3C7',
  },
  dark: {
    ink: '#F1F5F9',
    primary: '#586ACB',
    onPrimary: '#FFFFFF',
    accent: '#FBBF24',
    background: '#0B1220',
    card: '#151F30',
    muted: '#A3B1C6',
    border: '#2A374A',
    green: '#4ADE80',
    red: '#F87171',
    subtle: '#1B2738',
    selected: '#293859',
    input: '#101A2A',
    errorBackground: '#3B2028',
    successBackground: '#173127',
    warningBackground: '#3B301A',
  },
};

const authPalette: AppPalette = {
  ink: '#F8FAFC',
  primary: '#2563EB',
  onPrimary: '#FFFFFF',
  accent: '#22D3EE',
  background: '#020617',
  card: '#0B1428',
  muted: '#CBD5E1',
  border: 'rgba(255,255,255,0.14)',
  green: '#34D399',
  red: '#FB7185',
  subtle: '#101B30',
  selected: '#0C3654',
  input: '#050E20',
  errorBackground: '#3B2028',
  successBackground: '#102D2A',
  warningBackground: '#3B301A',
};

type ThemeContextValue = {
  preference: ThemePreference;
  colorScheme: 'light' | 'dark';
  colors: AppPalette;
  setPreference: (preference: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function MobileThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    void getThemePreference()
      .then((savedPreference) => {
        if (active) setPreferenceState(savedPreference);
      })
      .catch((error: unknown) => {
        console.error('Could not restore the saved theme preference.', error);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  const setPreference = useCallback(async (nextPreference: ThemePreference) => {
    await saveThemePreference(nextPreference);
    setPreferenceState(nextPreference);
  }, []);
  const colorScheme = preference === 'system'
    ? systemScheme === 'dark' ? 'dark' : 'light'
    : preference;
  const value = useMemo<ThemeContextValue>(() => ({
    preference,
    colorScheme,
    colors: palettes[colorScheme],
    setPreference,
  }), [colorScheme, preference, setPreference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function MobileAuthThemeProvider({ children }: PropsWithChildren) {
  const theme = useMobileTheme();
  const value = useMemo<ThemeContextValue>(() => ({
    ...theme,
    colorScheme: 'dark',
    colors: authPalette,
  }), [theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useMobileTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useMobileTheme must be used within MobileThemeProvider.');
  return context;
}
