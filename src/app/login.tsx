import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoicePills, Panel, PrimaryButton, SecondaryButton, TextField } from '@/components/mobile-ui';
import { getAuthErrorMessage, useAuth } from '@/lib/auth-context';
import { MobileAuthThemeProvider, useMobileTheme, type AppPalette } from '@/lib/theme-context';

type RegistrationPeriod = 'weeks' | 'months';

const welcomeSlides = [
  {
    label: 'Welcome & Speed',
    icon: '⚡',
    heading: 'Welcome to UPshop Business',
    description: 'Run sales, stock, and financial records from one simple workspace.',
    accent: '#22D3EE',
    iconBackground: 'rgba(34,211,238,0.16)',
    features: [
      { icon: '⚡', title: 'Fast checkout', detail: 'Record sales and payments with a streamlined checkout.' },
      { icon: '▦', title: 'Smart inventory', detail: 'Track shop stock, restocks, and low-stock items.' },
      { icon: '↗', title: 'Clear reports', detail: 'Follow sales, cash movement, and business balances.' },
    ],
  },
  {
    label: 'All-in-One Power',
    icon: '▱',
    heading: 'Everything to sell and grow',
    description: 'Keep the daily work of your business together in one place.',
    accent: '#60A5FA',
    iconBackground: 'rgba(59,130,246,0.18)',
    features: [
      { icon: '$', title: 'Payments', detail: 'Record cash, mobile money, and credit sales.' },
      { icon: '▦', title: 'Inventory', detail: 'Manage stock levels and supplier restocks.' },
      { icon: '↓', title: 'Customer balances', detail: 'Track credit sales, debts, and payments.' },
      { icon: '↑', title: 'Supplier balances', detail: 'Follow purchases, payables, and due dates.' },
      { icon: '↻', title: 'Offline-ready', detail: 'Continue working and sync when connected.' },
      { icon: 'AI', title: 'JAHWI assistant', detail: 'Get help with stock questions and reports.' },
    ],
  },
  {
    label: 'Why Trust UPshop',
    icon: '✓',
    heading: 'Your business, connected',
    description: 'Stay in control of your business wherever you work.',
    accent: '#34D399',
    iconBackground: 'rgba(16,185,129,0.18)',
    features: [
      { icon: '◇', title: 'Business privacy', detail: 'Your business records stay linked to your account.' },
      { icon: '↻', title: 'Connected data', detail: 'Sync your business data between mobile and desktop.' },
      { icon: '▣', title: 'Work across devices', detail: 'Use your account on mobile and desktop.' },
    ],
  },
];

export default function LoginScreen() {
  return (
    <MobileAuthThemeProvider>
      <LoginContent />
    </MobileAuthThemeProvider>
  );
}

function LoginContent() {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const { user, isLoading, authError, signIn, signUp, verifyEmail, resendVerificationCode } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [revenueTarget, setRevenueTarget] = useState('');
  const [operationPeriodMode, setOperationPeriodMode] = useState<RegistrationPeriod>('weeks');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'sign-in' | 'welcome' | 'sign-up' | 'verify'>('sign-in');
  const [welcomeSlide, setWelcomeSlide] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  if (isLoading) return null;
  if (user) return <Redirect href="/" />;

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setMessage(null);
    setIsError(false);
    try {
      await action();
      setMessage(successMessage);
    } catch (caught) {
      setMessage(getAuthErrorMessage(caught, 'The request could not be completed.'));
      setIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const createAccount = () => runAction(async () => {
    const result = await signUp({
      fullName,
      businessName,
      username,
      location,
      email,
      password,
      operationPeriodMode,
      revenueTarget: Number(revenueTarget.trim() || 0),
    });
    if (result.confirmationRequired) {
      setEmail(email.trim().toLowerCase());
      setCode('');
      setMode('verify');
    }
  }, 'Account created. Check your email for the six-digit confirmation code.');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.backgroundGlowTop} />
      <View pointerEvents="none" style={styles.backgroundGlowBottom} />
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Image
              source={require('@/assets/images/splash-icon.png')}
              style={styles.brandLogo}
              contentFit="contain"
            />
            <Text style={styles.brandName}>UPSHOP</Text>
            <Text style={styles.brandCaption}>BUSINESS MOBILE</Text>
          </View>

          <Panel style={styles.panel}>
            <Text style={styles.title}>
              {mode === 'sign-in'
                ? 'Sign in to UPshop'
                : mode === 'welcome'
                  ? 'Welcome to UPshop Enterprise'
                  : mode === 'sign-up'
                    ? 'Create your business account'
                    : 'Confirm your email'}
            </Text>
            <Text style={styles.subtitle}>
              {mode === 'sign-in'
                ? 'Sign in with the username and password created for your account.'
                : mode === 'welcome'
                  ? 'Discover the tools to manage and grow your business.'
                  : mode === 'sign-up'
                    ? 'Create an administrator account for your business. Use the same account to sign in on desktop.'
                    : 'Enter the six-digit code sent to your email address.'}
            </Text>

            {mode === 'welcome' ? (
              <>
                <View style={styles.slideIndicators}>
                  {welcomeSlides.map((slide, index) => {
                    const slideNumber = index + 1;
                    const selected = welcomeSlide === slideNumber;
                    return (
                      <Pressable
                        key={slide.label}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setWelcomeSlide(slideNumber)}
                        style={[styles.slideTab, selected && styles.slideTabSelected]}>
                        <Text style={[styles.slideTabText, selected && styles.slideTabTextSelected]}>
                          {slide.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {(() => {
                  const slide = welcomeSlides[welcomeSlide - 1];
                  return (
                    <>
                      <View style={styles.slideHero}>
                        <View style={[styles.slideHeroIcon, { backgroundColor: slide.iconBackground }]}>
                          <Text style={[styles.slideHeroIconText, { color: slide.accent }]}>{slide.icon}</Text>
                        </View>
                        <Text style={styles.slideHeading}>{slide.heading}</Text>
                        <Text style={styles.slideDescription}>{slide.description}</Text>
                      </View>
                      <View style={styles.featureGrid}>
                        {slide.features.map((feature) => (
                          <View key={feature.title} style={styles.featureCard}>
                            <View style={[styles.featureIcon, { backgroundColor: slide.iconBackground }]}>
                              <Text style={[styles.featureIconText, { color: slide.accent }]}>{feature.icon}</Text>
                            </View>
                            <Text style={styles.featureTitle}>{feature.title}</Text>
                            <Text style={styles.featureDetail}>{feature.detail}</Text>
                          </View>
                        ))}
                      </View>
                    </>
                  );
                })()}

                <View style={styles.slideNavigation}>
                  {welcomeSlide > 1 ? (
                    <SecondaryButton
                      label="Previous slide"
                      onPress={() => setWelcomeSlide((slide) => Math.max(1, slide - 1))}
                      style={styles.slideNavigationButton}
                    />
                  ) : null}
                  <PrimaryButton
                    label={welcomeSlide < welcomeSlides.length ? 'Next slide' : 'Get started & register'}
                    onPress={() => {
                      if (welcomeSlide < welcomeSlides.length) {
                        setWelcomeSlide((slide) => slide + 1);
                      } else {
                        setMode('sign-up');
                        setMessage(null);
                        setIsError(false);
                      }
                    }}
                    style={styles.slideNavigationButton}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setMode('sign-up');
                    setMessage(null);
                    setIsError(false);
                  }}
                  style={styles.slideTextAction}>
                  <Text style={styles.slideTextActionText}>Skip intro & register directly</Text>
                </Pressable>
                <SecondaryButton
                  label="Back to sign in"
                  onPress={() => setMode('sign-in')}
                  style={styles.actionButton}
                />
              </>
            ) : mode === 'sign-in' ? (
              <>
                <View style={styles.fields}>
                  <TextField
                    label="Username"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    placeholder="Your username"
                    returnKeyType="next"
                  />
                  <TextField
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!passwordVisible}
                    autoComplete="password"
                    placeholder="Your password"
                    onSubmitEditing={() => void runAction(
                      () => signIn(username, password),
                      'Signed in successfully.',
                    )}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                    accessibilityState={{ selected: passwordVisible }}
                    onPress={() => setPasswordVisible((visible) => !visible)}
                    style={styles.passwordToggle}>
                    <Text style={styles.passwordToggleText}>
                      {passwordVisible ? 'Hide password' : 'Show password'}
                    </Text>
                  </Pressable>
                </View>
                <PrimaryButton
                  label={busy ? 'Signing in…' : 'Sign in'}
                  disabled={busy}
                  onPress={() => void runAction(
                    () => signIn(username, password),
                    'Signed in successfully.',
                  )}
                  style={styles.actionButton}
                />
                <SecondaryButton
                  label="I need to confirm my email"
                  disabled={busy}
                  onPress={() => {
                    setCode('');
                    setMode('verify');
                    setMessage(null);
                    setIsError(false);
                  }}
                  style={styles.actionButton}
                />
                <SecondaryButton
                  label="Create a business account"
                  disabled={busy}
                  onPress={() => {
                    setWelcomeSlide(1);
                    setMode('welcome');
                    setMessage(null);
                    setIsError(false);
                  }}
                  style={styles.actionButton}
                />
              </>
            ) : mode === 'sign-up' ? (
              <>
                <View style={styles.fields}>
                  <TextField
                    label="Your full name"
                    value={fullName}
                    onChangeText={setFullName}
                    autoComplete="name"
                    placeholder="e.g. Alex Namusoke"
                  />
                  <TextField
                    label="Business name"
                    value={businessName}
                    onChangeText={setBusinessName}
                    autoComplete="organization"
                    placeholder="Your shop or business"
                  />
                  <TextField
                    label="Username"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    placeholder="3–30 letters, numbers, . _ -"
                  />
                  <TextField
                    label="Business location"
                    value={location}
                    onChangeText={setLocation}
                    autoComplete="street-address"
                    placeholder="Town or area"
                  />
                  <TextField
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="you@example.com"
                  />
                  <TextField
                    label="Password (at least 8 characters)"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!passwordVisible}
                    autoComplete="new-password"
                    placeholder="Create a password"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                    accessibilityState={{ selected: passwordVisible }}
                    onPress={() => setPasswordVisible((visible) => !visible)}
                    style={styles.passwordToggle}>
                    <Text style={styles.passwordToggleText}>
                      {passwordVisible ? 'Hide password' : 'Show password'}
                    </Text>
                  </Pressable>
                  <View style={styles.fields}>
                    <Text style={styles.fieldLabel}>Operating period</Text>
                    <ChoicePills<RegistrationPeriod>
                      value={operationPeriodMode}
                      options={[
                        { label: 'Weekly', value: 'weeks' },
                        { label: 'Monthly', value: 'months' },
                      ]}
                      onChange={setOperationPeriodMode}
                    />
                    <TextField
                      label="Revenue target (Shs)"
                      value={revenueTarget}
                      onChangeText={(value) => setRevenueTarget(value.replace(/\D/g, ''))}
                      keyboardType="number-pad"
                      placeholder="Optional"
                    />
                  </View>
                </View>
                <PrimaryButton
                  label={busy ? 'Creating account…' : 'Create account'}
                  disabled={busy}
                  onPress={() => void createAccount()}
                  style={styles.actionButton}
                />
                <SecondaryButton
                  label="Back to sign in"
                  disabled={busy}
                  onPress={() => {
                    setMode('sign-in');
                    setMessage(null);
                    setIsError(false);
                  }}
                  style={styles.actionButton}
                />
              </>
            ) : (
              <>
                <View style={styles.fields}>
                  <TextField
                    label="Account email"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="agent@example.com"
                  />
                  <TextField
                    label="Six-digit code"
                    value={code}
                    onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="000000"
                  />
                </View>
                <PrimaryButton
                  label={busy ? 'Confirming…' : 'Confirm and sign in'}
                  disabled={busy}
                  onPress={() => void runAction(
                    () => verifyEmail(email, code),
                    'Email confirmed.',
                  )}
                  style={styles.actionButton}
                />
                <SecondaryButton
                  label={busy ? 'Sending…' : 'Resend confirmation code'}
                  disabled={busy}
                  onPress={() => void runAction(
                    () => resendVerificationCode(email),
                    'If this account still needs confirmation, a new code has been requested.',
                  )}
                  style={styles.actionButton}
                />
                <SecondaryButton
                  label="Back to sign in"
                  disabled={busy}
                  onPress={() => {
                    setMode('sign-in');
                    setMessage(null);
                    setIsError(false);
                  }}
                  style={styles.actionButton}
                />
              </>
            )}

            {authError ? <Text style={styles.error}>{authError}</Text> : null}
            {message ? (
              <Text style={isError ? styles.error : styles.success}>{message}</Text>
            ) : null}
          </Panel>

          <Text style={styles.footer}>
            Your account uses the same Supabase business data as the UPshop desktop app.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (palette: AppPalette) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background, overflow: 'hidden' },
  backgroundGlowTop: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -190,
    right: -130,
    backgroundColor: 'rgba(6,182,212,0.12)',
  },
  backgroundGlowBottom: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    bottom: -180,
    left: -150,
    backgroundColor: 'rgba(37,99,235,0.13)',
  },
  keyboard: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 16,
  },
  brand: { alignItems: 'center', gap: 4, marginBottom: 4 },
  brandLogo: {
    width: 68,
    height: 68,
    borderRadius: 18,
    marginBottom: 4,
  },
  brandMark: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  brandMarkText: { color: palette.onPrimary, fontSize: 28, fontWeight: '900' },
  brandName: { color: palette.accent, fontSize: 25, fontWeight: '900', letterSpacing: 1.5 },
  brandCaption: { color: palette.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.8 },
  panel: {
    padding: 18,
    gap: 13,
    backgroundColor: 'rgba(11,20,40,0.92)',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  title: { color: palette.ink, fontSize: 20, fontWeight: '900' },
  subtitle: { color: palette.muted, fontSize: 11, lineHeight: 17, marginBottom: 4 },
  fields: { gap: 13 },
  fieldLabel: { color: palette.ink, fontSize: 11, fontWeight: '800' },
  passwordToggle: { alignSelf: 'flex-end', paddingVertical: 2 },
  passwordToggleText: { color: palette.primary, fontSize: 11, fontWeight: '700' },
  actionButton: { marginTop: 4 },
  slideIndicators: { flexDirection: 'row', gap: 6 },
  slideTab: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 5,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(2,6,23,0.55)',
  },
  slideTabSelected: {
    backgroundColor: 'rgba(8,145,178,0.25)',
    borderColor: 'rgba(34,211,238,0.55)',
  },
  slideTabText: { color: palette.muted, fontSize: 8, fontWeight: '700', textAlign: 'center' },
  slideTabTextSelected: { color: palette.accent },
  slideHero: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  slideHeroIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slideHeroIconText: { fontSize: 25, fontWeight: '900' },
  slideHeading: { color: palette.ink, fontSize: 18, lineHeight: 23, fontWeight: '900', textAlign: 'center' },
  slideDescription: { color: palette.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  featureCard: {
    width: '48%',
    minHeight: 105,
    padding: 10,
    gap: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(2,6,23,0.55)',
  },
  featureIcon: {
    width: 27,
    height: 27,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureIconText: { fontSize: 14, fontWeight: '900' },
  featureTitle: { color: palette.ink, fontSize: 10, fontWeight: '800' },
  featureDetail: { color: palette.muted, fontSize: 9, lineHeight: 13 },
  slideNavigation: { flexDirection: 'row', gap: 8 },
  slideNavigationButton: { flex: 1 },
  slideTextAction: { alignSelf: 'center', paddingVertical: 3 },
  slideTextActionText: { color: palette.accent, fontSize: 10, fontWeight: '700' },
  error: {
    color: palette.red,
    backgroundColor: palette.errorBackground,
    borderRadius: 10,
    padding: 10,
    fontSize: 10,
    lineHeight: 15,
  },
  success: {
    color: palette.green,
    backgroundColor: palette.successBackground,
    borderRadius: 10,
    padding: 10,
    fontSize: 10,
    lineHeight: 15,
  },
  footer: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
});
