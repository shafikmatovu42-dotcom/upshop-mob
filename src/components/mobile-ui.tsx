import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useAppUpdates } from '@/lib/app-updates';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

const menuItems = [
  { title: 'Home', hint: 'Business overview', href: '/' as const, icon: '⌂' },
  { title: 'Management', hint: 'Weekly cash and product movements', href: '/management' as const, icon: '◫' },
  { title: 'Returns', hint: 'Process customer sales returns', href: '/returns' as const, icon: '↶' },
  { title: 'Reports', hint: 'Sales and balances', href: '/reports' as const, icon: '▤' },
  { title: 'Settings', hint: 'Store and receipt setup', href: '/settings' as const, icon: '⚙' },
  { title: 'About', hint: 'About UPshop Management', href: '/about' as const, icon: 'i' },
];

export function AppPage({
  title,
  subtitle,
  children,
  home = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  home?: boolean;
}) {
  const styles = useMobileStyles();
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <ScreenHeader title={title} subtitle={subtitle} home={home} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.pageContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  home = false,
}: {
  title: string;
  subtitle?: string;
  home?: boolean;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const edgeSwipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (event, gesture) =>
          event.nativeEvent.pageX <= 24 && gesture.dx > 18 && Math.abs(gesture.dy) < 40,
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dx > 70) setMenuOpen(true);
        },
      }),
    [],
  );
  const {
    isChecking,
    isDownloading,
    isAvailable,
    isReadyToRestart,
    isDismissed,
    statusMessage,
    error: updateError,
    updateLabel,
    checkForUpdates,
    approveUpdate,
    dismissNotice,
  } = useAppUpdates();
  const hasUpdate = isAvailable || isReadyToRestart;
  const [showCollapsedNotice, setShowCollapsedNotice] = useState(false);
  const styles = useMobileStyles();

  return (
    <>
      {!menuOpen ? <View {...edgeSwipe.panHandlers} style={styles.edgeSwipeZone} /> : null}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hasUpdate ? 'Open navigation menu, update available' : 'Open navigation menu'}
          onPress={() => {
            setShowCollapsedNotice(false);
            setMenuOpen(true);
          }}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
          <Text style={styles.menuDots}>•••</Text>
          {hasUpdate ? <View style={styles.menuUpdateDot} /> : null}
        </Pressable>
        <View style={styles.headerBrand}>
          <Text style={styles.brandName}>UPSHOP</Text>
          <Text style={styles.brandCaption}>{home ? 'DIGITAL ENTERPRISE' : title.toUpperCase()}</Text>
        </View>
      </View>
      {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
      <Modal
        animationType="fade"
        transparent
        visible={menuOpen}
        onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.menuOverlay}>
          <Pressable
            accessibilityLabel="Close navigation menu"
            onPress={() => setMenuOpen(false)}
            style={StyleSheet.absoluteFill}
          />
          <SafeAreaView style={styles.drawer} edges={['top', 'bottom', 'left']}>
            <View style={styles.drawerTop}>
              <View>
                <Text style={styles.drawerBrand}>UPSHOP</Text>
                <Text style={styles.drawerCaption}>Navigate your business</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                onPress={() => setMenuOpen(false)}
                style={styles.closeButton}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            {hasUpdate && (!isDismissed || showCollapsedNotice) ? (
              <View style={styles.updateCard}>
                <View style={styles.updateHeaderRow}>
                  <View style={styles.updatePill}>
                    <View style={styles.updatePillDot} />
                    <Text style={styles.updatePillText}>
                      {isReadyToRestart ? 'READY TO APPLY' : 'UPDATE AVAILABLE'}
                    </Text>
                  </View>
                  {updateLabel ? <Text style={styles.updateMeta}>{updateLabel}</Text> : null}
                </View>
                <Text style={styles.updateTitle}>
                  {isReadyToRestart
                    ? 'Update downloaded and ready'
                    : 'A new app update is available'}
                </Text>
                <Text style={styles.updateDetail}>
                  {isReadyToRestart
                    ? 'Approve to restart UPShop and apply the latest update.'
                    : 'Approve to download the latest update and restart the app.'}
                </Text>
                {updateError ? <Text style={styles.updateError}>{updateError}</Text> : null}
                <View style={styles.updateActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isDownloading}
                    onPress={() => void approveUpdate()}
                    style={({ pressed }) => [
                      styles.updateApproveButton,
                      isDownloading && styles.disabledButton,
                      pressed && !isDownloading && styles.pressed,
                    ]}>
                    <Text style={styles.updateApproveText}>
                      {isDownloading
                        ? 'Downloading…'
                        : isReadyToRestart
                          ? 'Restart & Apply'
                          : 'Approve & Update'}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isDownloading}
                    onPress={() => {
                      setShowCollapsedNotice(false);
                      dismissNotice();
                    }}
                    style={({ pressed }) => [
                      styles.updateLaterButton,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.updateLaterText}>Later</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            <ScrollView
              style={styles.drawerScroll}
              contentContainerStyle={styles.drawerItems}
              showsVerticalScrollIndicator={false}>
              {menuItems.map((item) => (
                <Pressable
                  accessibilityRole="button"
                  key={item.title}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push(item.href);
                  }}
                  style={({ pressed }) => [styles.drawerItem, pressed && styles.pressed]}>
                  <View style={styles.drawerIcon}>
                    <Text style={styles.drawerIconText}>{item.icon}</Text>
                  </View>
                  <View style={styles.drawerItemText}>
                    <Text style={styles.drawerItemTitle}>{item.title}</Text>
                    <Text style={styles.drawerItemHint}>{item.hint}</Text>
                  </View>
                  <Text style={styles.drawerArrow}>›</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.drawerFooterWrap}>
              {hasUpdate && isDismissed && !showCollapsedNotice ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowCollapsedNotice(true)}
                  style={({ pressed }) => [styles.updateCollapsedBanner, pressed && styles.pressed]}>
                  <View style={styles.updatePillDot} />
                  <Text style={styles.updateCollapsedText}>Update available · Tap to approve</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={isChecking || isDownloading}
                  onPress={() => void checkForUpdates(true)}
                  style={({ pressed }) => [styles.checkUpdatesButton, pressed && styles.pressed]}>
                  <Text style={styles.checkUpdatesText}>
                    {isChecking ? 'Checking for updates…' : 'Check for updates'}
                  </Text>
                </Pressable>
              )}
              {statusMessage ? <Text style={styles.updateStatus}>{statusMessage}</Text> : null}
              {!hasUpdate && updateError ? <Text style={styles.updateError}>{updateError}</Text> : null}
              <Text style={styles.drawerFooter}>Saved on this device when offline</Text>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

export function Panel({ children, style }: { children: React.ReactNode; style?: object }) {
  const styles = useMobileStyles();
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SectionHeading({
  title,
  detail,
}: {
  title: string;
  detail?: string;
}) {
  const styles = useMobileStyles();
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
  );
}

export function TextField({
  label,
  style,
  ...props
}: TextInputProps & { label: string }) {
  const styles = useMobileStyles();
  const { colors } = useMobileTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={colors.muted}
        style={[styles.input, props.multiline && styles.multiline, style]}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: object;
}) {
  const styles = useMobileStyles();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressed,
        style,
      ]}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: object;
}) {
  const styles = useMobileStyles();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondaryButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressed,
        style,
      ]}>
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function ChoicePills<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { label: string; value: T }[];
  onChange: (value: T) => void;
}) {
  const styles = useMobileStyles();
  return (
    <View style={styles.choiceRow}>
      {options.map((option) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: option.value === value }}
          key={option.value}
          onPress={() => onChange(option.value)}
          style={[styles.choice, option.value === value && styles.choiceSelected]}>
          <Text style={[styles.choiceText, option.value === value && styles.choiceTextSelected]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FormSheet({
  title,
  visible,
  onClose,
  children,
}: {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const styles = useMobileStyles();
  return (
    <Modal
      animationType="slide"
      transparent
      visible={visible}
      onRequestClose={onClose}
      presentationStyle="overFullScreen">
      <KeyboardAvoidingView
        style={styles.sheetOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          accessibilityLabel="Close form"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.sheetHeading}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close form"
              onPress={onClose}
              style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function formatShillings(amount: number): string {
  return `Shs ${Math.round(amount).toLocaleString('en-UG')}`;
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  const styles = useMobileStyles();
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDetail}>{detail}</Text>
    </View>
  );
}

function useMobileStyles() {
  const { colors } = useMobileTheme();
  return useMemo(() => buildStyles(colors), [colors]);
}

const buildStyles = (palette: AppPalette) => StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: palette.background,
  },
  edgeSwipeZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 24,
    zIndex: 5,
  },
  scroll: {
    flex: 1,
  },
  pageContent: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  header: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    backgroundColor: palette.background,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  menuUpdateDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: palette.accent,
    borderWidth: 1.5,
    borderColor: palette.card,
  },
  menuDots: {
    color: palette.primary,
    fontSize: 20,
    letterSpacing: 1,
    fontWeight: '900',
  },
  headerBrand: {
    flex: 1,
  },
  brandName: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  brandCaption: {
    color: palette.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 2,
  },
  headerSubtitle: {
    color: palette.muted,
    fontSize: 11,
    marginHorizontal: 18,
    marginBottom: 5,
  },
  menuOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  drawer: {
    width: '84%',
    maxWidth: 360,
    backgroundColor: palette.background,
    paddingHorizontal: 17,
    paddingTop: 16,
    paddingBottom: 18,
    elevation: 18,
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 5, height: 0 },
  },
  drawerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    paddingBottom: 18,
  },
  drawerBrand: {
    color: palette.primary,
    fontWeight: '900',
    fontSize: 21,
    letterSpacing: 1,
  },
  drawerCaption: {
    color: palette.muted,
    fontSize: 11,
    marginTop: 3,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: palette.ink,
    fontSize: 25,
    lineHeight: 28,
  },
  drawerScroll: {
    flex: 1,
  },
  drawerItems: {
    gap: 7,
    paddingTop: 14,
    paddingBottom: 10,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
  },
  drawerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: palette.selected,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  drawerIconText: {
    color: palette.primary,
    fontWeight: '900',
    fontSize: 19,
  },
  drawerItemText: {
    flex: 1,
  },
  drawerItemTitle: {
    color: palette.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  drawerItemHint: {
    color: palette.muted,
    fontSize: 10,
    marginTop: 3,
  },
  drawerArrow: {
    color: palette.muted,
    fontSize: 22,
  },
  drawerFooterWrap: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingTop: 10,
    gap: 6,
  },
  drawerFooter: {
    color: palette.muted,
    fontSize: 10,
    textAlign: 'center',
    paddingVertical: 4,
  },
  updateCard: {
    marginTop: 12,
    backgroundColor: palette.warningBackground,
    borderWidth: 1,
    borderColor: palette.accent,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  updateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  updatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.warningBackground,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  updatePillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.accent,
  },
  updatePillText: {
    color: palette.ink,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  updateMeta: {
    color: palette.accent,
    fontSize: 9,
    fontWeight: '700',
  },
  updateTitle: {
    color: palette.ink,
    fontSize: 13,
    fontWeight: '900',
  },
  updateDetail: {
    color: palette.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  updateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  updateApproveButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  updateApproveText: {
    color: palette.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  updateLaterButton: {
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  updateLaterText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  updateCollapsedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: palette.warningBackground,
    borderWidth: 1,
    borderColor: palette.accent,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  updateCollapsedText: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  checkUpdatesButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  checkUpdatesText: {
    color: palette.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  updateStatus: {
    color: palette.muted,
    fontSize: 10,
    textAlign: 'center',
  },
  updateError: {
    color: palette.red,
    fontSize: 10,
    lineHeight: 14,
  },
  panel: {
    backgroundColor: palette.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 15,
  },
  sectionHeading: {
    marginBottom: 4,
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  sectionDetail: {
    color: palette.muted,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  input: {
    minHeight: 45,
    backgroundColor: palette.input,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: palette.ink,
    fontSize: 14,
  },
  multiline: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  primaryButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: palette.onPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.78,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  choice: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: palette.card,
  },
  choiceSelected: {
    borderColor: palette.primary,
    backgroundColor: palette.selected,
  },
  choiceText: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  choiceTextSelected: {
    color: palette.primary,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  sheet: {
    height: '88%',
    backgroundColor: palette.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 15,
  },
  sheetHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  sheetTitle: {
    color: palette.ink,
    fontSize: 18,
    fontWeight: '900',
  },
  sheetContent: {
    padding: 18,
    paddingBottom: 28,
    gap: 13,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 22,
    gap: 7,
  },
  emptyTitle: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  emptyDetail: {
    color: palette.muted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
  },
});
