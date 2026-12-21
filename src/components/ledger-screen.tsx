import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import {
  AppPage,
  ChoicePills,
  EmptyState,
  FormSheet,
  formatShillings,
  Panel,
  PrimaryButton,
  SectionHeading,
  SecondaryButton,
  TextField,
} from '@/components/mobile-ui';
import { useScreenData } from '@/hooks/use-screen-data';
import { useAuth } from '@/lib/auth-context';
import {
  AccountKind,
  AccountRecord,
  addManualAccount,
  getAccounts,
  PaymentMethod,
  recordAccountPayment,
} from '@/lib/local-database';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

type AccountForm = {
  name: string;
  contact: string;
  amount: string;
  dueDate: string;
  note: string;
};

const emptyForm: AccountForm = {
  name: '',
  contact: '',
  amount: '',
  dueDate: '',
  note: '',
};

const paymentOptions: { label: string; value: PaymentMethod }[] = [
  { label: 'Cash', value: 'cash' },
  { label: 'Mobile money', value: 'mobile_money' },
  { label: 'Bank transfer', value: 'bank_transfer' },
];

export default function LedgerScreen({ kind }: { kind: AccountKind }) {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const isDebtor = kind === 'debtor';
  const { syncNow } = useAuth();
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<AccountRecord | null>(null);
  const [accountForm, setAccountForm] = useState(emptyForm);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentNote, setPaymentNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAccounts = useCallback(() => getAccounts(kind), [kind]);
  const { data: accounts, loading, error, refresh } = useScreenData<AccountRecord[]>(loadAccounts, []);
  const visibleAccounts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return accounts.filter((account) => {
      const matchesSearch =
        !query || `${account.name} ${account.contact} ${account.description}`.toLowerCase().includes(query);
      return matchesSearch;
    });
  }, [accounts, search]);
  const outstanding = accounts.reduce((total, account) => total + account.balance, 0);
  const overdueCount = accounts.filter(
    (account) => account.balance > 0 && account.dueDate && account.dueDate < new Date().toISOString().slice(0, 10),
  ).length;

  const title = isDebtor ? 'Debtors' : 'Creditors';
  const singular = isDebtor ? 'debtor' : 'creditor';
  const party = isDebtor ? 'customer' : 'supplier';

  const submitAccount = async () => {
    setSaving(true);
    setActionError(null);
    try {
      await addManualAccount(kind, {
        name: accountForm.name,
        contact: accountForm.contact,
        amount: Number(accountForm.amount.trim()),
        dueDate: accountForm.dueDate.trim() || null,
        note: accountForm.note,
      });
      setAccountForm(emptyForm);
      setAddOpen(false);
      await refresh();
      void syncNow();
      Alert.alert(`${title} record added`, `The ${singular} balance is saved offline.`);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : `Could not add this ${singular}.`);
    } finally {
      setSaving(false);
    }
  };

  const openPaymentForm = (account: AccountRecord) => {
    setSelectedAccount(account);
    setPaymentAmount(String(account.balance));
    setPaymentMethod('cash');
    setPaymentNote('');
    setActionError(null);
  };

  const submitPayment = async () => {
    if (!selectedAccount) return;
    setSaving(true);
    setActionError(null);
    try {
      const amount = Number(paymentAmount.trim());
      const remaining = await recordAccountPayment(
        kind,
        selectedAccount.id,
        amount,
        paymentMethod,
        paymentNote,
      );
      setSelectedAccount(null);
      await refresh();
      void syncNow();
      Alert.alert(
        'Payment recorded',
        remaining === 0
          ? `${selectedAccount.name}'s balance is fully settled.`
          : `${formatShillings(remaining)} remains outstanding.`,
      );
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not save this payment.');
    } finally {
      setSaving(false);
    }
  };

  const filteredBalance = visibleAccounts.reduce((total, account) => total + account.balance, 0);

  return (
    <>
      <AppPage
        title={title}
        subtitle={isDebtor ? 'Customer credit balances and collections' : 'Supplier balances and settlements'}>
        <Panel>
          <SectionHeading
            title={isDebtor ? 'Customer balances' : 'Supplier liabilities'}
            detail={isDebtor
              ? 'Credit sales create debtor records automatically. You can also add an opening balance.'
              : 'Credit stock purchases create creditor records automatically. You can also add an opening balance.'}
          />
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{accounts.length}</Text>
              <Text style={styles.statLabel}>Accounts</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{formatShillings(outstanding)}</Text>
              <Text style={styles.statLabel}>Outstanding</Text>
            </View>
            <View style={styles.stat}>
              <Text style={[styles.statValue, overdueCount > 0 && styles.overdueText]}>
                {overdueCount}
              </Text>
              <Text style={styles.statLabel}>Overdue</Text>
            </View>
          </View>
        </Panel>

        <PrimaryButton
          label={`＋ Add ${isDebtor ? 'customer balance' : 'supplier balance'}`}
          onPress={() => {
            setAccountForm(emptyForm);
            setActionError(null);
            setAddOpen(true);
          }}
        />
        <TextField
          label={`Search ${title.toLowerCase()}`}
          value={search}
          onChangeText={setSearch}
          placeholder={`Name or ${isDebtor ? 'phone' : 'supplier'} contact`}
          autoCapitalize="none"
        />
        {error ? <Text style={styles.errorText}>Could not load {title.toLowerCase()}: {error}</Text> : null}
        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        {loading && accounts.length === 0 ? (
          <EmptyState title={`Loading ${title.toLowerCase()}`} detail="Reading your local account ledger…" />
        ) : visibleAccounts.length === 0 ? (
          <EmptyState
            title={search ? 'No matching accounts' : `No ${title.toLowerCase()} yet`}
            detail={
              search
                ? 'Try another name or contact.'
                : isDebtor
                  ? 'Credit sales will add customers here automatically.'
                  : 'Credit stock purchases will add suppliers here automatically.'
            }
          />
        ) : (
          <>
            <Text style={styles.listSummary}>
              Showing {visibleAccounts.length} · {formatShillings(filteredBalance)} remaining
            </Text>
            <View style={styles.accountList}>
              {visibleAccounts.map((account) => {
                const isOverdue =
                  account.balance > 0 &&
                  Boolean(account.dueDate) &&
                  account.dueDate! < new Date().toISOString().slice(0, 10);
                const settled = account.balance === 0;
                return (
                  <Panel key={account.id} style={styles.accountCard}>
                    <View style={styles.accountTop}>
                      <View style={styles.accountIdentity}>
                        <Text style={styles.accountName}>{account.name}</Text>
                        <Text style={styles.accountContact}>
                          {account.contact || (isDebtor ? 'Customer' : 'Supplier')}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.status,
                          settled ? styles.settledStatus : isOverdue ? styles.overdueStatus : styles.openStatus,
                        ]}>
                        {settled ? 'SETTLED' : isOverdue ? 'OVERDUE' : 'OPEN'}
                      </Text>
                    </View>
                    <View style={styles.balanceRow}>
                      <View>
                        <Text style={styles.accountCaption}>Original</Text>
                        <Text style={styles.accountAmount}>{formatShillings(account.totalAmount)}</Text>
                      </View>
                      <View>
                        <Text style={styles.accountCaption}>Paid</Text>
                        <Text style={styles.accountAmount}>{formatShillings(account.amountPaid)}</Text>
                      </View>
                      <View>
                        <Text style={styles.accountCaption}>Remaining</Text>
                        <Text style={[styles.accountAmount, styles.remainingAmount]}>
                          {formatShillings(account.balance)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.accountFooter}>
                      <Text style={styles.dueDate}>
                        {account.dueDate ? `Due ${account.dueDate}` : 'No due date'}
                        {account.sourceId ? ` · From ${isDebtor ? 'sale' : 'purchase'}` : ' · Manual entry'}
                      </Text>
                      {!settled ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => openPaymentForm(account)}
                          style={styles.payButton}>
                          <Text style={styles.payButtonText}>{isDebtor ? 'Record payment' : 'Pay supplier'}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {account.note ? <Text style={styles.noteText}>{account.note}</Text> : null}
                  </Panel>
                );
              })}
            </View>
          </>
        )}
      </AppPage>

      <FormSheet
        title={`Add ${isDebtor ? 'customer balance' : 'supplier balance'}`}
        visible={addOpen}
        onClose={() => {
          setAddOpen(false);
          setActionError(null);
        }}>
        <SectionHeading
          title={`Manual ${singular} entry`}
          detail={`Use this for an existing ${party} balance not created by a new transaction.`}
        />
        <TextField
          label={`${isDebtor ? 'Customer' : 'Supplier'} name`}
          value={accountForm.name}
          onChangeText={(name) => setAccountForm((current) => ({ ...current, name }))}
          placeholder={isDebtor ? 'Customer full name' : 'Supplier or business name'}
          autoCapitalize="words"
        />
        <TextField
          label="Phone / contact (optional)"
          value={accountForm.contact}
          onChangeText={(contact) => setAccountForm((current) => ({ ...current, contact }))}
          keyboardType="phone-pad"
        />
        <TextField
          label="Amount owed (Shs)"
          value={accountForm.amount}
          onChangeText={(amount) => setAccountForm((current) => ({ ...current, amount }))}
          keyboardType="number-pad"
          placeholder="0"
        />
        <TextField
          label="Due date (optional)"
          value={accountForm.dueDate}
          onChangeText={(dueDate) => setAccountForm((current) => ({ ...current, dueDate }))}
          placeholder="YYYY-MM-DD"
        />
        <TextField
          label="Note (optional)"
          value={accountForm.note}
          onChangeText={(note) => setAccountForm((current) => ({ ...current, note }))}
          multiline
          placeholder="Add context for this balance"
        />
        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        <PrimaryButton
          label={saving ? 'Saving…' : `Save ${singular}`}
          disabled={saving}
          onPress={() => void submitAccount()}
        />
      </FormSheet>

      <FormSheet
        title={isDebtor ? 'Record customer payment' : 'Record supplier payment'}
        visible={Boolean(selectedAccount)}
        onClose={() => {
          setSelectedAccount(null);
          setActionError(null);
        }}>
        {selectedAccount ? (
          <>
            <SectionHeading
              title={selectedAccount.name}
              detail={`Remaining balance: ${formatShillings(selectedAccount.balance)}`}
            />
            <TextField
              label="Payment amount (Shs)"
              value={paymentAmount}
              onChangeText={setPaymentAmount}
              keyboardType="number-pad"
            />
            <Text style={styles.formLabel}>Payment method</Text>
            <ChoicePills value={paymentMethod} options={paymentOptions} onChange={setPaymentMethod} />
            <TextField
              label="Note (optional)"
              value={paymentNote}
              onChangeText={setPaymentNote}
              placeholder="Reference or payment details"
            />
            {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
            <PrimaryButton
              label={saving ? 'Saving…' : 'Save payment'}
              disabled={saving}
              onPress={() => void submitPayment()}
            />
            <SecondaryButton label="Cancel" onPress={() => setSelectedAccount(null)} />
          </>
        ) : null}
      </FormSheet>
    </>
  );
}

const createStyles = (palette: AppPalette) => ({
  statsRow: { flexDirection: 'row' as const, gap: 7, marginTop: 13 },
  stat: { flex: 1, backgroundColor: palette.subtle, borderRadius: 12, padding: 10, minWidth: 0 },
  statValue: { color: palette.ink, fontSize: 13, fontWeight: '900' as const },
  statLabel: { color: palette.muted, fontSize: 9, marginTop: 4 },
  overdueText: { color: palette.red },
  listSummary: { color: palette.muted, fontSize: 10, fontWeight: '700' as const },
  accountList: { gap: 10 },
  accountCard: { padding: 13 },
  accountTop: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: 8 },
  accountIdentity: { flex: 1 },
  accountName: { color: palette.ink, fontSize: 13, fontWeight: '900' as const },
  accountContact: { color: palette.muted, fontSize: 10, marginTop: 3 },
  status: { overflow: 'hidden' as const, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 5, fontSize: 8, fontWeight: '900' as const },
  settledStatus: { color: palette.green, backgroundColor: palette.successBackground },
  overdueStatus: { color: palette.red, backgroundColor: palette.errorBackground },
  openStatus: { color: palette.ink, backgroundColor: palette.warningBackground },
  balanceRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 6, paddingVertical: 12, marginTop: 11, borderTopWidth: 1, borderTopColor: palette.border, borderBottomWidth: 1, borderBottomColor: palette.border },
  accountCaption: { color: palette.muted, fontSize: 8, fontWeight: '700' as const },
  accountAmount: { color: palette.ink, fontSize: 10, fontWeight: '800' as const, marginTop: 4 },
  remainingAmount: { color: palette.primary, fontWeight: '900' as const },
  accountFooter: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: 6, paddingTop: 10 },
  dueDate: { flex: 1, color: palette.muted, fontSize: 9, lineHeight: 14 },
  payButton: { backgroundColor: palette.selected, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 8 },
  payButtonText: { color: palette.primary, fontSize: 9, fontWeight: '900' as const },
  noteText: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 8 },
  errorText: { color: palette.red, fontSize: 11, lineHeight: 16 },
  formLabel: { color: palette.ink, fontSize: 11, fontWeight: '800' as const, marginBottom: -5 },
});
