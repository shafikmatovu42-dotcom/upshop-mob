import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import {
  AppPage,
  ChoicePills,
  EmptyState,
  formatShillings,
  Panel,
  PrimaryButton,
  SectionHeading,
  TextField,
} from '@/components/mobile-ui';
import { useScreenData } from '@/hooks/use-screen-data';
import { useAuth } from '@/lib/auth-context';
import {
  getReturnableSales,
  processSaleReturn,
  ReturnableSale,
  SaleReturnItem,
} from '@/lib/local-database';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

type ReturnStockStatus = 'reinstated' | 'discarded';

export default function ReturnsScreen() {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const { catalogRevision } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<SaleReturnItem | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [stockStatus, setStockStatus] = useState<ReturnStockStatus>('reinstated');
  const [saving, setSaving] = useState(false);

  const loadSales = useCallback(() => getReturnableSales(search), [search]);
  const { data: sales, loading, error, refresh } = useScreenData<ReturnableSale[]>(
    loadSales,
    [],
    catalogRevision,
  );

  const selectItem = (saleId: string, item: SaleReturnItem) => {
    setSelectedSale(saleId);
    setSelectedItem(item);
    setQuantity('1');
    setReason('');
  };

  const submitReturn = async () => {
    if (!selectedSale || !selectedItem) return;
    setSaving(true);
    try {
      await processSaleReturn({
        saleId: selectedSale,
        productId: selectedItem.productId,
        quantity: Number(quantity),
        reason,
        stockStatus,
      });
      setSelectedSale(null);
      setSelectedItem(null);
      setReason('');
      await refresh();
      Alert.alert(
        'Return recorded',
        stockStatus === 'reinstated'
          ? 'The returned quantity was added back to shop stock.'
          : 'The returned quantity was marked as damaged and was not added to stock.',
      );
    } catch (caught) {
      Alert.alert('Could not process return', caught instanceof Error ? caught.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppPage title="Returns" subtitle="Verify a sale and process a customer return offline">
      <Panel>
        <SectionHeading
          title="Return inwards"
          detail="Search by customer, product, or sale ID. Returned amounts are deducted from the sale and the stock status is recorded."
        />
        <TextField
          label="Find a sale"
          value={search}
          onChangeText={setSearch}
          placeholder="Customer, product, or sale ID"
          autoCapitalize="none"
        />
      </Panel>

      {error ? <Text style={styles.error}>Could not load sales: {error}</Text> : null}
      {loading && sales.length === 0 ? (
        <EmptyState title="Loading sales" detail="Reading your offline sales history…" />
      ) : sales.length === 0 ? (
        <EmptyState
          title={search ? 'No matching sales' : 'No sales available to return'}
          detail={search ? 'Try another customer, product, or sale ID.' : 'Sales with remaining quantities will appear here.'}
        />
      ) : (
        sales.map((sale) => (
          <Panel key={sale.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: selectedSale === sale.id }}
              onPress={() => setSelectedSale(selectedSale === sale.id ? null : sale.id)}
              style={styles.saleHeading}>
              <View style={styles.saleInfo}>
                <Text style={styles.saleName}>{sale.customerName}</Text>
                <Text style={styles.saleMeta}>
                  Sale #{sale.id.slice(0, 8)} · {sale.paymentMethod.replace('_', ' ')} · {new Date(sale.createdAt).toLocaleString()}
                </Text>
              </View>
              <Text style={styles.saleTotal}>{formatShillings(sale.total)}</Text>
            </Pressable>

            {selectedSale === sale.id ? (
              <View style={styles.items}>
                <Text style={styles.sectionLabel}>Select returned product</Text>
                {sale.items.map((item) => {
                  const remaining = item.quantity - item.returnedQuantity;
                  const selected = selectedSale === sale.id && selectedItem?.productId === item.productId;
                  return (
                    <Pressable
                      key={item.productId}
                      disabled={remaining <= 0}
                      onPress={() => selectItem(sale.id, item)}
                      style={[styles.itemRow, selected && styles.itemSelected, remaining <= 0 && styles.itemDisabled]}>
                      <View style={styles.itemInfo}>
                        <Text style={styles.itemName}>{item.productName}</Text>
                        <Text style={styles.itemMeta}>
                          {remaining} of {item.quantity} available · {formatShillings(item.unitPrice)} each
                        </Text>
                      </View>
                      <Text style={styles.selectLabel}>{selected ? 'Selected' : 'Select'}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </Panel>
        ))
      )}

      {selectedItem ? (
        <Panel>
          <SectionHeading
            title="Process return"
            detail={`${selectedItem.productName} · ${selectedItem.quantity - selectedItem.returnedQuantity} item(s) available`}
          />
          <TextField
            label="Quantity returned"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="number-pad"
            placeholder="1"
          />
          <Text style={styles.sectionLabel}>Returned item condition</Text>
          <ChoicePills
            value={stockStatus}
            options={[
              { label: 'Good · add to stock', value: 'reinstated' },
              { label: 'Damaged · do not restock', value: 'discarded' },
            ]}
            onChange={setStockStatus}
          />
          <TextField
            label="Reason"
            value={reason}
            onChangeText={setReason}
            placeholder="Optional reason for return"
            multiline
          />
          <Text style={styles.refund}>
            Refund / sale adjustment: {formatShillings(selectedItem.unitPrice * (Number(quantity) || 0))}
          </Text>
          <PrimaryButton
            label={saving ? 'Saving return…' : 'Confirm return'}
            disabled={saving}
            onPress={() => void submitReturn()}
          />
        </Panel>
      ) : null}

      <Text style={styles.offlineNote}>
        Returns are saved on this device. A good-condition item is restored to shop stock; damaged items are recorded without restocking.
      </Text>
    </AppPage>
  );
}

const createStyles = (palette: AppPalette) => ({
  error: { color: palette.red, fontSize: 11 },
  saleHeading: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  saleInfo: { flex: 1 },
  saleName: { color: palette.ink, fontSize: 12, fontWeight: '900' as const },
  saleMeta: { color: palette.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  saleTotal: { color: palette.primary, fontSize: 11, fontWeight: '900' as const },
  items: { marginTop: 14, gap: 7 },
  sectionLabel: { color: palette.ink, fontSize: 10, fontWeight: '900' as const },
  itemRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, padding: 10, backgroundColor: palette.subtle, borderRadius: 11, borderWidth: 1, borderColor: palette.border },
  itemSelected: { borderColor: palette.primary, backgroundColor: palette.selected },
  itemDisabled: { opacity: 0.5 },
  itemInfo: { flex: 1 },
  itemName: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  itemMeta: { color: palette.muted, fontSize: 9, marginTop: 4 },
  selectLabel: { color: palette.primary, fontSize: 9, fontWeight: '900' as const },
  refund: { color: palette.primary, fontSize: 11, fontWeight: '900' as const },
  offlineNote: { color: palette.muted, fontSize: 9, lineHeight: 14, textAlign: 'center' as const },
});
