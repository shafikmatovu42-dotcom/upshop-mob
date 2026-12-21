import { useCallback, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';

import {
  AppPage,
  ChoicePills,
  formatShillings,
  Panel,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '@/components/mobile-ui';
import { useScreenData } from '@/hooks/use-screen-data';
import {
  DEFAULT_SETTINGS,
  getStoreSettings,
  saveStoreSettings,
  type PrinterConnectionMode,
  type StoreSettings,
  type ThemePreference,
} from '@/lib/local-database';
import { printReceipt, resolveReceiptBrand } from '@/lib/receipt-printer';
import { useAuth } from '@/lib/auth-context';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

type SettingsSectionId = 'appearance' | 'account' | 'business' | 'printing' | 'storage';

type SettingsData = {
  store: StoreSettings;
};

const initialSettings: SettingsData = {
  store: DEFAULT_SETTINGS,
};

const sectionItems: {
  id: SettingsSectionId;
  title: string;
  hint: string;
  icon: string;
}[] = [
  { id: 'appearance', title: 'Appearance', hint: 'System, light, or dark theme', icon: '◐' },
  { id: 'account', title: 'Cloud account', hint: 'Sync status and account session', icon: '☁' },
  { id: 'business', title: 'Business profile', hint: 'Store name, owner, location, target', icon: '⌂' },
  { id: 'printing', title: 'Receipt printing', hint: 'Bluetooth, paper size, receipt template', icon: '⎙' },
  { id: 'storage', title: 'Offline storage', hint: 'Local SQLite database and queue', icon: '▦' },
];

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useMobileTheme();
  const styles = createStyles(colors);
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(null);
  const [saving, setSaving] = useState(false);
  const [printingTest, setPrintingTest] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [weeklyTargetInput, setWeeklyTargetInput] = useState<string | null>(null);
  const {
    user,
    isSyncing,
    pendingSyncCount,
    syncMessage,
    syncNow,
    signOut,
  } = useAuth();
  const loadSettings = useCallback(async (): Promise<SettingsData> => {
    const store = await getStoreSettings();
    return {
      store: {
        ...store,
        businessName:
          store.businessName === DEFAULT_SETTINGS.businessName && user?.businessName
            ? user.businessName
            : store.businessName,
        ownerName: store.ownerName || user?.fullName || '',
        location: store.location || user?.location || '',
      },
    };
  }, [user]);
  const { data, setData, loading, error, refresh } = useScreenData(loadSettings, initialSettings);

  const toggleSection = (id: SettingsSectionId) => {
    setActiveSection((current) => (current === id ? null : id));
  };

  const updateStore = <Key extends keyof StoreSettings>(key: Key, value: StoreSettings[Key]) => {
    setData((current) => ({ ...current, store: { ...current.store, [key]: value } }));
  };

  const updateTheme = async (value: ThemePreference) => {
    setThemeError(null);
    try {
      await setPreference(value);
    } catch (caught) {
      setThemeError(caught instanceof Error ? caught.message : 'Could not save your theme preference.');
    }
  };

  const save = async () => {
    setSaveError(null);
    const weeklyTarget = Number((weeklyTargetInput ?? String(data.store.weeklyTarget)).trim() || 0);
    if (!Number.isSafeInteger(weeklyTarget) || weeklyTarget < 0) {
      setSaveError('Weekly target must be a non-negative whole number.');
      return;
    }

    setSaving(true);
    try {
      await saveStoreSettings({ ...data.store, weeklyTarget });
      await refresh();
      setWeeklyTargetInput(String(weeklyTarget));
      Alert.alert('Settings saved', 'Your preferences are stored on this device.');
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not save your settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrint = async () => {
    setPrintError(null);
    setPrintingTest(true);
    try {
      await printReceipt(
        {
          saleId: 'TEST01',
          createdAt: new Date().toISOString(),
          customerName: 'Sample Customer',
          paymentMethod: 'cash',
          total: 25000,
          items: [
            { name: 'Sample Item A', quantity: 2, unitPrice: 10000 },
            { name: 'Sample Item B', quantity: 1, unitPrice: 5000 },
          ],
        },
        data.store,
        user,
      );
    } catch (caught) {
      setPrintError(caught instanceof Error ? caught.message : 'Could not open the print dialog.');
    } finally {
      setPrintingTest(false);
    }
  };

  const handleSignOut = async () => {
    setAccountError(null);
    try {
      await signOut();
    } catch (caught) {
      setAccountError(caught instanceof Error ? caught.message : 'Could not sign out.');
    }
  };

  const renderSectionContent = (id: SettingsSectionId) => {
    if (id === 'appearance') {
      return (
        <View style={styles.sectionBody}>
          <Text style={styles.sectionHint}>Choose a theme for every screen on this device.</Text>
          <ChoicePills<ThemePreference>
            value={preference}
            options={[
              { label: 'System', value: 'system' },
              { label: 'Light', value: 'light' },
              { label: 'Dark', value: 'dark' },
            ]}
            onChange={(value) => void updateTheme(value)}
          />
          {themeError ? <Text style={styles.errorText}>{themeError}</Text> : null}
        </View>
      );
    }

    if (id === 'account') {
      return (
        <View style={styles.sectionBody}>
          <View style={styles.accountRow}>
            <View style={styles.accountCopy}>
              <Text style={styles.settingTitle}>{user?.fullName || user?.username}</Text>
              <Text style={styles.settingDetail}>
                {user?.role === 'agent' ? 'Agent' : 'Administrator'} · {user?.businessName || user?.email}
              </Text>
            </View>
            <Text style={styles.readyBadge}>CONNECTED</Text>
          </View>
          <Text style={styles.settingDetail}>
            {pendingSyncCount} queued change{pendingSyncCount === 1 ? '' : 's'} ·{' '}
            {syncMessage || 'Product sync will start automatically.'}
          </Text>
          <PrimaryButton
            label={isSyncing ? 'Syncing…' : 'Sync business data'}
            disabled={isSyncing}
            onPress={() => void syncNow()}
          />
          <SecondaryButton label="Sign out" onPress={() => void handleSignOut()} />
          {accountError ? <Text style={styles.errorText}>{accountError}</Text> : null}
        </View>
      );
    }

    if (id === 'business') {
      return (
        <View style={styles.sectionBody}>
          <TextField
            label="Business name"
            value={data.store.businessName}
            onChangeText={(value) => updateStore('businessName', value)}
            placeholder="UPSHOP Enterprise"
          />
          <TextField
            label="Owner / cashier name"
            value={data.store.ownerName}
            onChangeText={(value) => updateStore('ownerName', value)}
            placeholder="Your name"
          />
          <TextField
            label="Business location"
            value={data.store.location}
            onChangeText={(value) => updateStore('location', value)}
            placeholder="Town or area"
          />
          <TextField
            label="Weekly sales target (Shs)"
            value={weeklyTargetInput ?? String(data.store.weeklyTarget)}
            onChangeText={setWeeklyTargetInput}
            keyboardType="number-pad"
          />
          {data.store.weeklyTarget > 0 ? (
            <Text style={styles.settingDetail}>
              Current weekly target: {formatShillings(data.store.weeklyTarget)}
            </Text>
          ) : null}
        </View>
      );
    }

    if (id === 'printing') {
      const brand = resolveReceiptBrand(data.store, user);
      return (
        <View style={styles.sectionBody}>
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.settingTitle}>Enable receipt printing</Text>
              <Text style={styles.settingDetail}>
                {data.store.receiptPrintingEnabled
                  ? 'Receipts can be printed after checkout'
                  : 'Receipts are not requested after checkout'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Enable receipt printing"
              value={data.store.receiptPrintingEnabled}
              onValueChange={(value) => updateStore('receiptPrintingEnabled', value)}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={data.store.receiptPrintingEnabled ? colors.primary : colors.subtle}
            />
          </View>

          {data.store.receiptPrintingEnabled ? (
            <View style={styles.sectionBody}>
              <Text style={styles.fieldLabel}>Printer connection</Text>
              <ChoicePills<PrinterConnectionMode>
                value={data.store.printerConnection}
                options={[
                  { label: 'Bluetooth', value: 'bluetooth' },
                  { label: 'System / Wi-Fi', value: 'system' },
                  { label: 'Network IP', value: 'network' },
                ]}
                onChange={(value) => updateStore('printerConnection', value)}
              />
              <TextField
                label="Printer name"
                value={data.store.printerName}
                onChangeText={(value) => updateStore('printerName', value)}
                placeholder="e.g. UPshop Thermal Receipt-58"
              />
              {data.store.printerConnection === 'network' ? (
                <TextField
                  label="Printer IP (network printers)"
                  value={data.store.printerIp}
                  onChangeText={(value) => updateStore('printerIp', value)}
                  placeholder="e.g. 192.168.1.50"
                  autoCapitalize="none"
                  keyboardType="numbers-and-punctuation"
                />
              ) : null}
              <Text style={styles.fieldLabel}>Receipt paper width</Text>
              <ChoicePills<'58mm' | '80mm'>
                value={data.store.receiptPaperWidth}
                options={[
                  { label: '58 mm', value: '58mm' },
                  { label: '80 mm', value: '80mm' },
                ]}
                onChange={(value) => updateStore('receiptPaperWidth', value)}
              />

              <View style={styles.switchRow}>
                <View style={styles.switchCopy}>
                  <Text style={styles.settingTitle}>Auto-print after sale</Text>
                  <Text style={styles.settingDetail}>
                    Open the print dialog automatically when a sale is saved
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Auto-print after sale"
                  value={data.store.receiptAutoPrint}
                  onValueChange={(value) => updateStore('receiptAutoPrint', value)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={data.store.receiptAutoPrint ? colors.primary : colors.subtle}
                />
              </View>

              <View style={styles.templateHeader}>
                <Text style={styles.templateTitle}>Receipt format template</Text>
                <Text style={styles.settingDetail}>
                  Enter the business details, telephone, and slogan printed on every receipt.
                </Text>
              </View>
              <TextField
                label="Business name"
                value={data.store.businessName}
                onChangeText={(value) => updateStore('businessName', value)}
                placeholder="e.g. Noway Business Center"
              />
              <TextField
                label="Business location"
                value={data.store.location}
                onChangeText={(value) => updateStore('location', value)}
                placeholder="e.g. Plot 12 Main Street, Kampala"
              />
              <TextField
                label="Business telephone"
                value={data.store.receiptPhone}
                onChangeText={(value) => updateStore('receiptPhone', value)}
                placeholder="e.g. +256 700 000000"
                keyboardType="phone-pad"
              />
              <TextField
                label="Receipt header title"
                value={data.store.receiptHeaderTitle}
                onChangeText={(value) => updateStore('receiptHeaderTitle', value)}
                placeholder="e.g. SALES RECEIPT"
              />
              <TextField
                label="Extra subtitle / TIN (optional)"
                value={data.store.receiptSubtitle}
                onChangeText={(value) => updateStore('receiptSubtitle', value)}
                placeholder="Optional TIN or branch note"
              />
              <View style={styles.switchRow}>
                <View style={styles.switchCopy}>
                  <Text style={styles.settingTitle}>Show customer & payment method</Text>
                </View>
                <Switch
                  accessibilityLabel="Show customer and payment method"
                  value={data.store.receiptShowCustomer}
                  onValueChange={(value) => updateStore('receiptShowCustomer', value)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={data.store.receiptShowCustomer ? colors.primary : colors.subtle}
                />
              </View>
              <View style={styles.switchRow}>
                <View style={styles.switchCopy}>
                  <Text style={styles.settingTitle}>Show cashier / owner name</Text>
                </View>
                <Switch
                  accessibilityLabel="Show cashier name"
                  value={data.store.receiptShowCashier}
                  onValueChange={(value) => updateStore('receiptShowCashier', value)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={data.store.receiptShowCashier ? colors.primary : colors.subtle}
                />
              </View>
              <TextField
                label="Business slogan (bottom)"
                value={data.store.receiptFooterNote}
                onChangeText={(value) => updateStore('receiptFooterNote', value)}
                placeholder="e.g. Quality goods at fair prices!"
                multiline
              />

              <View style={styles.previewBox}>
                <Text style={styles.previewLabel}>
                  LIVE PREVIEW ({data.store.receiptPaperWidth.toUpperCase()})
                </Text>
                <Text style={styles.previewMono}>{brand.businessName.toUpperCase()}</Text>
                {brand.location ? (
                  <Text style={styles.previewMonoMuted}>{brand.location}</Text>
                ) : null}
                {brand.phone ? (
                  <Text style={styles.previewMonoMuted}>Tel: {brand.phone}</Text>
                ) : null}
                {brand.subtitle ? (
                  <Text style={styles.previewMonoMuted}>{brand.subtitle}</Text>
                ) : null}
                {brand.headerTitle ? (
                  <Text style={styles.previewMonoBold}>{brand.headerTitle}</Text>
                ) : null}
                <Text style={styles.previewDivider}>------------------------</Text>
                <Text style={styles.previewMonoLeft}>Receipt: #TEST01</Text>
                {data.store.receiptShowCustomer ? (
                  <Text style={styles.previewMonoLeft}>Customer: Sample Customer (Cash)</Text>
                ) : null}
                {data.store.receiptShowCashier && brand.cashierName ? (
                  <Text style={styles.previewMonoLeft}>Cashier: {brand.cashierName}</Text>
                ) : null}
                <Text style={styles.previewDivider}>------------------------</Text>
                <Text style={styles.previewMonoLeft}>2 × Sample Item A      Shs 20,000</Text>
                <Text style={styles.previewMonoLeft}>1 × Sample Item B       Shs 5,000</Text>
                <Text style={styles.previewDivider}>------------------------</Text>
                <Text style={styles.previewMonoBold}>TOTAL: Shs 25,000</Text>
                {brand.slogan ? (
                  <Text style={styles.previewMonoMuted}>{brand.slogan}</Text>
                ) : null}
                <Text style={styles.previewPowered}>Powered by UPSHOP</Text>
              </View>

              <View style={styles.notice}>
                <Text style={styles.noticeText}>
                  Bluetooth & Wi-Fi printers print through the device print service (pair your
                  Bluetooth printer or enable its print service in Android/iOS settings).
                </Text>
              </View>
              {printError ? <Text style={styles.errorText}>{printError}</Text> : null}
              <SecondaryButton
                label={printingTest ? 'Opening print dialog…' : 'Test print receipt'}
                disabled={printingTest}
                onPress={() => void handleTestPrint()}
              />
            </View>
          ) : null}
        </View>
      );
    }

    return (
      <View style={styles.sectionBody}>
        <View style={styles.statusRow}>
          <View>
            <Text style={styles.settingTitle}>Local database</Text>
            <Text style={styles.settingDetail}>Available offline · changes are saved immediately</Text>
          </View>
          <Text style={styles.readyBadge}>READY</Text>
        </View>
        <View style={[styles.statusRow, styles.pendingRow]}>
          <View>
            <Text style={styles.settingTitle}>Queued changes</Text>
            <Text style={styles.settingDetail}>
              Products, sales, purchases, customer balances, and supplier balances sync when online.
            </Text>
          </View>
          <Text style={styles.pendingCount}>{loading ? '…' : pendingSyncCount}</Text>
        </View>
        <Text style={styles.settingDetail}>
          Local records are stored in a separate SQLite database for each business account.
        </Text>
      </View>
    );
  };

  return (
    <AppPage title="Settings" subtitle="Tap a section below to view or edit preferences">
      {error ? <Text style={styles.errorText}>Could not load settings: {error}</Text> : null}

      <View style={styles.sectionList}>
        {sectionItems.map((section) => {
          const isOpen = activeSection === section.id;
          return (
            <Panel key={section.id} style={styles.sectionCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                onPress={() => toggleSection(section.id)}
                style={({ pressed }) => [styles.sectionTrigger, pressed && styles.pressed]}>
                <View style={styles.sectionIcon}>
                  <Text style={styles.sectionIconText}>{section.icon}</Text>
                </View>
                <View style={styles.sectionTextWrap}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                  <Text style={styles.sectionHint}>{section.hint}</Text>
                </View>
                <Text style={styles.sectionChevron}>{isOpen ? '⌄' : '›'}</Text>
              </Pressable>
              {isOpen ? renderSectionContent(section.id) : null}
            </Panel>
          );
        })}
      </View>

      {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}
      <PrimaryButton
        label={saving ? 'Saving settings…' : 'Save settings'}
        disabled={saving}
        onPress={() => void save()}
      />
    </AppPage>
  );
}

const createStyles = (palette: AppPalette) => ({
  sectionList: { gap: 9 },
  sectionCard: { padding: 0, overflow: 'hidden' as const },
  sectionTrigger: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    minHeight: 62,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pressed: { opacity: 0.78 },
  sectionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: palette.selected,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginRight: 11,
  },
  sectionIconText: { color: palette.primary, fontWeight: '900' as const, fontSize: 18 },
  sectionTextWrap: { flex: 1 },
  sectionTitle: { color: palette.ink, fontSize: 13, fontWeight: '800' as const },
  sectionHint: { color: palette.muted, fontSize: 10, marginTop: 2, lineHeight: 14 },
  sectionChevron: { color: palette.muted, fontSize: 22, paddingLeft: 6 },
  sectionBody: {
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  accountRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 10,
  },
  accountCopy: { flex: 1 },
  switchRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  switchCopy: { flex: 1 },
  settingTitle: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  settingDetail: { color: palette.muted, fontSize: 10, lineHeight: 14, marginTop: 3 },
  fieldLabel: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  templateHeader: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingTop: 10,
  },
  templateTitle: { color: palette.ink, fontSize: 12, fontWeight: '900' as const },
  previewBox: {
    backgroundColor: palette.subtle,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  previewLabel: {
    color: palette.muted,
    fontSize: 9,
    fontWeight: '900' as const,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  previewMono: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '800' as const,
    textAlign: 'center' as const,
    fontFamily: 'monospace',
  },
  previewMonoBold: {
    color: palette.ink,
    fontSize: 11,
    fontWeight: '900' as const,
    textAlign: 'center' as const,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  previewMonoMuted: {
    color: palette.muted,
    fontSize: 10,
    textAlign: 'center' as const,
    fontFamily: 'monospace',
  },
  previewMonoLeft: {
    color: palette.ink,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  previewDivider: {
    color: palette.muted,
    fontSize: 10,
    textAlign: 'center' as const,
    fontFamily: 'monospace',
    marginVertical: 2,
  },
  previewPowered: {
    color: palette.muted,
    fontSize: 9,
    textAlign: 'left' as const,
    fontFamily: 'monospace',
    marginTop: 8,
  },
  notice: { backgroundColor: palette.selected, borderRadius: 11, padding: 11 },
  noticeText: { color: palette.ink, fontSize: 10, lineHeight: 15 },
  statusRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 8,
    paddingVertical: 8,
  },
  pendingRow: { alignItems: 'flex-start' as const, borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 12 },
  readyBadge: {
    color: palette.green,
    backgroundColor: palette.successBackground,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 8,
    fontWeight: '900' as const,
  },
  pendingCount: { color: palette.primary, fontSize: 16, fontWeight: '900' as const },
  errorText: { color: palette.red, fontSize: 11, lineHeight: 16 },
});
