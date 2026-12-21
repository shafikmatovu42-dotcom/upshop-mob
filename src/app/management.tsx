import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import {
  AppPage,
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
  deleteManagementEntry,
  getManagementActivities,
  getManagementSummary,
  getProducts,
  getProductLoans,
  LedgerEntry,
  ManagementActivity,
  ManagementSummary,
  Product,
  ProductLoan,
  recordProductLoan,
  returnProductLoan,
  saveManagementEntry,
} from '@/lib/local-database';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

type ManagementData = {
  summary: ManagementSummary;
  activities: ManagementActivity[];
  loans: ProductLoan[];
  products: Product[];
};

type ListFilter = 'all' | 'inflow' | 'expense' | 'lent' | 'retrieved' | 'borrowed' | 'returned';

const emptySummary: ManagementSummary = {
  inflows: 0,
  expenses: 0,
  lent: 0,
  retrieved: 0,
  borrowed: 0,
  returnedToSupplier: 0,
  trend: [],
};
const emptyData: ManagementData = { summary: emptySummary, activities: [], loans: [], products: [] };

function defaultDueDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

export default function ManagementScreen() {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const { catalogRevision } = useAuth();
  const [filter, setFilter] = useState<ListFilter>('all');
  const [search, setSearch] = useState('');
  const [entryKind, setEntryKind] = useState<LedgerEntry['kind']>('expense');
  const [entryDraft, setEntryDraft] = useState<LedgerEntry | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryCategory, setEntryCategory] = useState('');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [entryOpen, setEntryOpen] = useState(false);
  const [loanDirection, setLoanDirection] = useState<ProductLoan['direction']>('lent');
  const [loanName, setLoanName] = useState('');
  const [loanLocation, setLoanLocation] = useState('');
  const [loanProductSearch, setLoanProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [loanQuantity, setLoanQuantity] = useState('1');
  const [loanDueDate, setLoanDueDate] = useState(defaultDueDate);
  const [loanOpen, setLoanOpen] = useState(false);
  const [returningLoan, setReturningLoan] = useState<ProductLoan | null>(null);
  const [returnQuantity, setReturnQuantity] = useState('1');

  const loadData = useCallback(async (): Promise<ManagementData> => {
    const [summary, activities, loans, products] = await Promise.all([
      getManagementSummary(),
      getManagementActivities(search),
      getProductLoans(search),
      getProducts(),
    ]);
    return { summary, activities, loans, products };
  }, [search]);
  const { data, loading, error, refresh } = useScreenData(loadData, emptyData, catalogRevision);

  const filteredProducts = useMemo(() => {
    const query = loanProductSearch.trim().toLowerCase();
    return data.products.filter((product) =>
      `${product.name} ${product.category} ${product.variant}`.toLowerCase().includes(query),
    );
  }, [data.products, loanProductSearch]);

  const openEntry = (kind: LedgerEntry['kind'], entry?: ManagementActivity) => {
    const manualEntry = entry?.source === 'manual' ? entry : null;
    setEntryKind(kind);
    setEntryDraft(manualEntry);
    setEntryTitle(manualEntry?.title ?? '');
    setEntryCategory(manualEntry?.category ?? '');
    setEntryAmount(manualEntry ? String(manualEntry.amount) : '');
    setEntryNote(manualEntry?.note ?? '');
    setEntryOpen(true);
  };

  const saveEntry = async () => {
    try {
      await saveManagementEntry({
        ...(entryDraft ? { id: entryDraft.id } : {}),
        kind: entryKind,
        title: entryTitle,
        category: entryCategory,
        amount: Number(entryAmount),
        note: entryNote,
      });
      setEntryOpen(false);
      await refresh();
    } catch (caught) {
      Alert.alert('Could not save entry', caught instanceof Error ? caught.message : 'Try again.');
    }
  };

  const removeEntry = (entry: ManagementActivity) => {
    Alert.alert('Delete record?', `Remove "${entry.title}" from the local ledger?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteManagementEntry(entry.id).then(refresh).catch((caught: unknown) => {
            Alert.alert('Could not delete record', caught instanceof Error ? caught.message : 'Try again.');
          });
        },
      },
    ]);
  };

  const openLoan = (direction: ProductLoan['direction']) => {
    setLoanDirection(direction);
    setLoanName('');
    setLoanLocation('');
    setSelectedProduct(null);
    setLoanProductSearch('');
    setLoanQuantity('1');
    setLoanDueDate(defaultDueDate());
    setLoanOpen(true);
  };

  const saveLoan = async () => {
    if (!selectedProduct) {
      Alert.alert('Choose a product', 'Select a product from your inventory first.');
      return;
    }
    try {
      await recordProductLoan({
        direction: loanDirection,
        counterparty: loanName,
        location: loanLocation,
        productId: selectedProduct.id,
        quantity: Number(loanQuantity),
        dueDate: loanDueDate,
      });
      setLoanOpen(false);
      await refresh();
    } catch (caught) {
      Alert.alert('Could not save product movement', caught instanceof Error ? caught.message : 'Try again.');
    }
  };

  const saveReturn = async () => {
    if (!returningLoan) return;
    try {
      await returnProductLoan(returningLoan.id, Number(returnQuantity));
      setReturningLoan(null);
      await refresh();
    } catch (caught) {
      Alert.alert('Could not record retrieval', caught instanceof Error ? caught.message : 'Try again.');
    }
  };

  const visibleLoans = data.loans.filter((loan) => {
    const outstanding = loan.quantity - loan.returnedQuantity;
    if (filter === 'lent') return loan.direction === 'lent' && outstanding > 0;
    if (filter === 'retrieved') return loan.direction === 'lent' && loan.returnedQuantity > 0;
    if (filter === 'borrowed') return loan.direction === 'borrowed' && outstanding > 0;
    if (filter === 'returned') return loan.direction === 'borrowed' && loan.returnedQuantity > 0;
    return false;
  });
  const visibleActivities = data.activities.filter((item) => {
    if (filter === 'inflow') return item.kind === 'inflow';
    if (filter === 'expense') return item.kind === 'expense';
    return false;
  });
  const maxAmounts = {
    inflows: Math.max(1, ...data.summary.trend.map((item) => item.inflows)),
    expenses: Math.max(1, ...data.summary.trend.map((item) => item.expenses)),
    lent: Math.max(1, ...data.summary.trend.map((item) => item.lent)),
    borrowed: Math.max(1, ...data.summary.trend.map((item) => item.borrowed)),
  };

  return (
    <>
      <AppPage title="Management" subtitle="Weekly cash flow and product movements · stored offline">
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Panel>
          <SectionHeading title="Weekly overview" detail="Tap a total to inspect its transactions." />
          <View style={styles.metrics}>
            <OverviewCard
              label="Total inflows"
              value={formatShillings(data.summary.inflows)}
              detail="Sales, payments & recorded income"
              selected={filter === 'inflow'}
              onPress={() => setFilter(filter === 'inflow' ? 'all' : 'inflow')}
              styles={styles}
            />
            <OverviewCard
              label="Total expenses"
              value={formatShillings(data.summary.expenses)}
              detail="Recorded business outflows"
              selected={filter === 'expense'}
              onPress={() => setFilter(filter === 'expense' ? 'all' : 'expense')}
              styles={styles}
            />
            <OverviewCard
              label="Products lent"
              value={`${data.summary.lent} items`}
              detail="Items lent this week"
              selected={filter === 'lent'}
              onPress={() => setFilter(filter === 'lent' ? 'all' : 'lent')}
              styles={styles}
            />
            <OverviewCard
              label="Retrieved"
              value={`${data.summary.retrieved} items`}
              detail="Items returned by borrowers"
              selected={filter === 'retrieved'}
              onPress={() => setFilter(filter === 'retrieved' ? 'all' : 'retrieved')}
              styles={styles}
            />
            <OverviewCard
              label="Products borrowed"
              value={`${data.summary.borrowed} items`}
              detail="Received from suppliers"
              selected={filter === 'borrowed'}
              onPress={() => setFilter(filter === 'borrowed' ? 'all' : 'borrowed')}
              styles={styles}
            />
            <OverviewCard
              label="Returned to suppliers"
              value={`${data.summary.returnedToSupplier} items`}
              detail="Borrowed items sent back"
              selected={filter === 'returned'}
              onPress={() => setFilter(filter === 'returned' ? 'all' : 'returned')}
              styles={styles}
            />
          </View>
        </Panel>

        <Panel>
          <SectionHeading title="Quick actions" detail="Sales and customer payments are included automatically." />
          <View style={styles.actionGrid}>
            <ActionButton label="Record inflow" onPress={() => openEntry('inflow')} styles={styles} />
            <ActionButton label="Record expense" onPress={() => openEntry('expense')} styles={styles} />
            <ActionButton label="Lend product" onPress={() => openLoan('lent')} styles={styles} />
            <ActionButton label="Borrow product" onPress={() => openLoan('borrowed')} styles={styles} />
            <ActionButton
              label="Retrieve / return"
              onPress={() => setFilter('lent')}
              styles={styles}
            />
          </View>
        </Panel>

        {filter !== 'all' ? (
          <Panel>
            <SectionHeading
              title={filterTitle(filter)}
              detail="These records are stored on this device and are available offline."
            />
            <TextField
              label={filter === 'inflow' || filter === 'expense' ? 'Search entries' : 'Search borrower, supplier or product'}
              value={search}
              onChangeText={setSearch}
              placeholder="Type to search"
              autoCapitalize="none"
            />
            {filter === 'inflow' || filter === 'expense' ? (
              visibleActivities.length === 0 ? (
                <EmptyState title="No matching entries" detail="Sales and customer payments appear automatically under inflows." />
              ) : visibleActivities.map((entry) => (
                <View key={`${entry.source}-${entry.id}`} style={styles.recordRow}>
                  <View style={styles.recordInfo}>
                    <Text style={styles.recordTitle}>{entry.title}</Text>
                    <Text style={styles.recordMeta}>
                      {entry.category} · {new Date(entry.createdAt).toLocaleString()}
                    </Text>
                    {entry.note ? <Text style={styles.recordMeta}>{entry.note}</Text> : null}
                  </View>
                  <View style={styles.recordActions}>
                    <Text style={styles.money}>{formatShillings(entry.amount)}</Text>
                    {entry.source === 'manual' ? (
                      <View style={styles.inlineActions}>
                        <TextButton label="Edit" onPress={() => openEntry(entry.kind, entry)} styles={styles} />
                        <TextButton label="Delete" onPress={() => removeEntry(entry)} styles={styles} />
                      </View>
                    ) : null}
                  </View>
                </View>
              ))
            ) : visibleLoans.length === 0 ? (
              <EmptyState title="No matching product movements" detail="Record a lending or borrowing action to see it here." />
            ) : visibleLoans.map((loan) => (
              <View key={loan.id} style={styles.loanCard}>
                <View style={styles.recordInfo}>
                  <Text style={styles.recordTitle}>{loan.productName} · {loan.quantity} item(s)</Text>
                  <Text style={styles.recordMeta}>
                    {loan.direction === 'lent' ? 'Borrower' : 'Supplier'}: {loan.counterparty}
                  </Text>
                  {loan.location ? <Text style={styles.recordMeta}>Location: {loan.location}</Text> : null}
                  <Text style={styles.recordMeta}>
                    Added {new Date(loan.createdAt).toLocaleDateString()}
                    {loan.dueDate ? ` · Due ${loan.dueDate}` : ''}
                  </Text>
                  <Text style={styles.recordStatus}>
                    {loan.quantity - loan.returnedQuantity > 0
                      ? `${loan.quantity - loan.returnedQuantity} still out`
                      : 'Fully returned'}
                    {loan.returnedQuantity > 0 ? ` · ${loan.returnedQuantity} returned` : ''}
                  </Text>
                </View>
                {loan.quantity > loan.returnedQuantity ? (
                  <SecondaryButton
                    label={loan.direction === 'lent' ? 'Retrieve' : 'Return'}
                    onPress={() => {
                      setReturningLoan(loan);
                      setReturnQuantity(String(loan.quantity - loan.returnedQuantity));
                    }}
                  />
                ) : null}
              </View>
            ))}
          </Panel>
        ) : null}

        <Panel>
          <SectionHeading title="Weekly activity" detail="Daily money movement and product quantities." />
          <TrendChart label="Inflows" color={colors.green} values={data.summary.trend.map((item) => item.inflows)} max={maxAmounts.inflows} days={data.summary.trend.map((item) => item.day)} money styles={styles} />
          <TrendChart label="Expenses" color={colors.red} values={data.summary.trend.map((item) => item.expenses)} max={maxAmounts.expenses} days={data.summary.trend.map((item) => item.day)} money styles={styles} />
          <TrendChart label="Products lent" color={colors.primary} values={data.summary.trend.map((item) => item.lent)} max={maxAmounts.lent} days={data.summary.trend.map((item) => item.day)} styles={styles} />
          <TrendChart label="Products borrowed" color={colors.accent} values={data.summary.trend.map((item) => item.borrowed)} max={maxAmounts.borrowed} days={data.summary.trend.map((item) => item.day)} styles={styles} />
          {loading ? <Text style={styles.muted}>Updating weekly figures…</Text> : null}
        </Panel>
        <Text style={styles.offlineNote}>
          Inflows, expenses, and product lending records are saved locally on this device. They are not synced to the cloud.
        </Text>
      </AppPage>

      <FormSheet title={entryDraft ? 'Edit ledger entry' : entryKind === 'inflow' ? 'Record inflow' : 'Record expense'} visible={entryOpen} onClose={() => setEntryOpen(false)}>
        <TextField label="Description" value={entryTitle} onChangeText={setEntryTitle} placeholder={entryKind === 'inflow' ? 'e.g. Owner contribution' : 'e.g. Transport'} />
        <TextField label="Category" value={entryCategory} onChangeText={setEntryCategory} placeholder="Optional" />
        <TextField label="Amount (Shs)" value={entryAmount} onChangeText={setEntryAmount} keyboardType="number-pad" placeholder="0" />
        <TextField label="Notes" value={entryNote} onChangeText={setEntryNote} multiline placeholder="Optional details" />
        <PrimaryButton label="Save entry" onPress={() => void saveEntry()} />
        <SecondaryButton label="Cancel" onPress={() => setEntryOpen(false)} />
      </FormSheet>

      <FormSheet title={loanDirection === 'lent' ? 'Lend product' : 'Borrow product'} visible={loanOpen} onClose={() => setLoanOpen(false)}>
        <TextField label={loanDirection === 'lent' ? 'Borrower name' : 'Supplier name'} value={loanName} onChangeText={setLoanName} placeholder="Name" autoCapitalize="words" />
        <TextField label="Location" value={loanLocation} onChangeText={setLoanLocation} placeholder="Optional location" />
        <TextField label="Find product" value={loanProductSearch} onChangeText={setLoanProductSearch} placeholder="Search inventory" autoCapitalize="none" />
        <View style={styles.productChoices}>
          {filteredProducts.map((product) => (
            <Pressable
              key={product.id}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedProduct?.id === product.id }}
              onPress={() => setSelectedProduct(product)}
              style={[styles.productChoice, selectedProduct?.id === product.id && styles.productChoiceSelected]}>
              <Text style={styles.recordTitle}>{product.name}</Text>
              <Text style={styles.recordMeta}>{product.shopStock} in shop · {product.category}</Text>
            </Pressable>
          ))}
          {filteredProducts.length === 0 ? <EmptyState title="No products found" detail="Add the product to inventory first." /> : null}
        </View>
        <TextField label="Quantity" value={loanQuantity} onChangeText={setLoanQuantity} keyboardType="number-pad" placeholder="1" />
        <TextField label="Date to retrieve / return" value={loanDueDate} onChangeText={setLoanDueDate} placeholder="YYYY-MM-DD" />
        <PrimaryButton label={loanDirection === 'lent' ? 'Record lending' : 'Record borrowing'} onPress={() => void saveLoan()} />
        <SecondaryButton label="Cancel" onPress={() => setLoanOpen(false)} />
      </FormSheet>

      <FormSheet title={returningLoan?.direction === 'lent' ? 'Retrieve lent product' : 'Return borrowed product'} visible={Boolean(returningLoan)} onClose={() => setReturningLoan(null)}>
        {returningLoan ? (
          <>
            <Text style={styles.recordMeta}>
              {returningLoan.productName} · {returningLoan.counterparty} · {returningLoan.quantity - returningLoan.returnedQuantity} outstanding
            </Text>
            <TextField label="Quantity to return" value={returnQuantity} onChangeText={setReturnQuantity} keyboardType="number-pad" placeholder="1" />
            <PrimaryButton label="Save return" onPress={() => void saveReturn()} />
            <SecondaryButton label="Cancel" onPress={() => setReturningLoan(null)} />
          </>
        ) : null}
      </FormSheet>
    </>
  );
}

function OverviewCard({
  label,
  value,
  detail,
  selected,
  onPress,
  styles,
}: {
  label: string;
  value: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.metricCard, selected && styles.metricSelected]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  onPress,
  styles,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionButton}>
      <Text style={styles.actionButtonText}>＋ {label}</Text>
    </Pressable>
  );
}

function TextButton({
  label,
  onPress,
  styles,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable onPress={onPress}>
      <Text style={styles.textButton}>{label}</Text>
    </Pressable>
  );
}

function TrendChart({
  label,
  color,
  values,
  max,
  days,
  money = false,
  styles,
}: {
  label: string;
  color: string;
  values: number[];
  max: number;
  days: string[];
  money?: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.chartBlock}>
      <Text style={styles.chartTitle}>{label}</Text>
      <View style={styles.chartBars}>
        {values.map((value, index) => (
          <View key={`${label}-${index}`} style={styles.chartColumn}>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { height: `${value ? Math.max(8, value / max * 100) : 0}%`, backgroundColor: color }]} />
            </View>
            <Text style={styles.chartDay}>{days[index]}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.chartFootnote}>
        {money ? formatShillings(values.reduce((sum, value) => sum + value, 0)) : `${values.reduce((sum, value) => sum + value, 0)} items this week`}
      </Text>
    </View>
  );
}

function filterTitle(filter: ListFilter): string {
  const labels: Record<ListFilter, string> = {
    all: 'Transactions',
    inflow: 'Income & inflows',
    expense: 'Expenses & outflows',
    lent: 'Products still out',
    retrieved: 'Retrieved products',
    borrowed: 'Borrowed products still out',
    returned: 'Products returned to suppliers',
  };
  return labels[filter];
}

const createStyles = (palette: AppPalette) => ({
  error: { color: palette.red, fontSize: 11 },
  metrics: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 9, marginTop: 12 },
  metricCard: { width: '48%' as const, flexGrow: 1, minWidth: 140, padding: 11, borderRadius: 13, backgroundColor: palette.subtle, borderWidth: 1, borderColor: palette.border },
  metricSelected: { borderColor: palette.primary, backgroundColor: palette.selected },
  metricLabel: { color: palette.muted, fontSize: 9, fontWeight: '800' as const, textTransform: 'uppercase' as const },
  metricValue: { color: palette.ink, fontSize: 14, fontWeight: '900' as const, marginTop: 7 },
  metricDetail: { color: palette.muted, fontSize: 9, lineHeight: 13, marginTop: 5 },
  actionGrid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, marginTop: 12 },
  actionButton: { width: '48%' as const, flexGrow: 1, minHeight: 43, justifyContent: 'center' as const, paddingHorizontal: 10, borderRadius: 11, backgroundColor: palette.selected },
  actionButtonText: { color: palette.primary, fontSize: 10, fontWeight: '900' as const },
  recordRow: { flexDirection: 'row' as const, alignItems: 'center' as const, borderTopWidth: 1, borderTopColor: palette.border, paddingVertical: 11, gap: 8 },
  recordInfo: { flex: 1 },
  recordTitle: { color: palette.ink, fontSize: 11, fontWeight: '900' as const },
  recordMeta: { color: palette.muted, fontSize: 9, lineHeight: 14, marginTop: 3 },
  recordStatus: { color: palette.primary, fontSize: 9, fontWeight: '900' as const, marginTop: 5 },
  recordActions: { alignItems: 'flex-end' as const, gap: 7 },
  inlineActions: { flexDirection: 'row' as const, gap: 10 },
  money: { color: palette.green, fontSize: 10, fontWeight: '900' as const },
  textButton: { color: palette.primary, fontSize: 9, fontWeight: '800' as const },
  loanCard: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, borderTopWidth: 1, borderTopColor: palette.border, paddingVertical: 11 },
  productChoices: { gap: 6 },
  productChoice: { borderWidth: 1, borderColor: palette.border, backgroundColor: palette.subtle, padding: 10, borderRadius: 11 },
  productChoiceSelected: { borderColor: palette.primary, backgroundColor: palette.selected },
  chartBlock: { borderTopWidth: 1, borderTopColor: palette.border, marginTop: 12, paddingTop: 12 },
  chartTitle: { color: palette.ink, fontSize: 10, fontWeight: '900' as const },
  chartBars: { flexDirection: 'row' as const, height: 83, justifyContent: 'space-between' as const, gap: 7, marginTop: 7 },
  chartColumn: { flex: 1, alignItems: 'center' as const, justifyContent: 'flex-end' as const },
  barTrack: { width: '100%' as const, height: 60, justifyContent: 'flex-end' as const, backgroundColor: palette.subtle, borderRadius: 6, overflow: 'hidden' as const },
  barFill: { width: '68%' as const, alignSelf: 'center' as const, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  chartDay: { color: palette.muted, fontSize: 8, marginTop: 5 },
  chartFootnote: { color: palette.muted, fontSize: 9, textAlign: 'right' as const, marginTop: 4 },
  muted: { color: palette.muted, fontSize: 10, marginTop: 10 },
  offlineNote: { color: palette.muted, fontSize: 9, lineHeight: 14, textAlign: 'center' as const },
});
