import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';

import {
  AppPage,
  ChoicePills,
  EmptyState,
  FormSheet,
  formatShillings,
  Panel,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '@/components/mobile-ui';
import { useScreenData } from '@/hooks/use-screen-data';
import { useAuth } from '@/lib/auth-context';
import { printReceipt, type ReceiptPayload } from '@/lib/receipt-printer';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';
import {
  getProducts,
  getStoreSettings,
  Product,
  recordSale,
  SalePaymentMethod,
} from '@/lib/local-database';

type CartLine = { productId: string; quantity: number; unitPrice: string };

function defaultDueDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

export default function SaleScreen() {
  const { user, catalogRevision, syncNow } = useAuth();
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [paymentMethod, setPaymentMethod] = useState<SalePaymentMethod>('cash');
  const [saving, setSaving] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const loadProducts = useCallback(() => getProducts(), []);
  const { data: products, loading, error, refresh } = useScreenData<Product[]>(
    loadProducts,
    [],
    catalogRevision,
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((product) => product.category))).sort()],
    [products],
  );
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory = category === 'All' || product.category === category;
      const matchesSearch =
        !query ||
        `${product.name} ${product.category} ${product.variant}`.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [category, products, search]);
  const cartItems = cart
    .map((line) => ({
      ...line,
      product: products.find((product) => product.id === line.productId),
    }))
    .filter((line): line is CartLine & { product: Product } => Boolean(line.product));
  const cartTotal = cartItems.reduce(
    (total, line) => total + (Number(line.unitPrice) || 0) * line.quantity,
    0,
  );
  const cartCount = cartItems.reduce((total, line) => total + line.quantity, 0);

  const addItem = (product: Product) => {
    setCart((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (existing && existing.quantity >= product.shopStock) return current;
      if (!existing && product.shopStock < 1) return current;
      return existing
        ? current.map((line) =>
            line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [...current, { productId: product.id, quantity: 1, unitPrice: String(product.sellingPrice) }];
    });
  };

  const changeQuantity = (product: Product, amount: number) => {
    setCart((current) =>
      current
        .map((line) =>
          line.productId === product.id
            ? { ...line, quantity: Math.min(product.shopStock, line.quantity + amount) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const finishSale = async () => {
    setSaving(true);
    setCheckoutError(null);
    try {
      const receiptItems = cartItems.map((line) => ({
        name: line.product.name,
        quantity: line.quantity,
        unitPrice: Number(line.unitPrice),
      }));
      const receiptCustomer = customerName.trim() || 'Walk-in customer';
      const receiptMethod = paymentMethod;

      const sale = await recordSale({
        customerName,
        paymentMethod,
        dueDate: paymentMethod === 'credit' ? dueDate : null,
        note: '',
        items: cartItems.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: Number(line.unitPrice),
        })),
      });
      const settings = await getStoreSettings();
      const receiptPayload: ReceiptPayload = {
        saleId: sale.id,
        createdAt: new Date().toISOString(),
        customerName: receiptCustomer,
        paymentMethod: receiptMethod,
        total: sale.total,
        items: receiptItems,
      };
      setCart([]);
      setCartOpen(false);
      setCustomerName('');
      setPaymentMethod('cash');
      await refresh();
      void syncNow();

      if (settings.receiptPrintingEnabled && settings.receiptAutoPrint) {
        try {
          await printReceipt(receiptPayload, settings, user);
        } catch (printError) {
          Alert.alert(
            'Sale saved offline',
            `${formatShillings(sale.total)} recorded, but printing failed: ${printError instanceof Error ? printError.message : 'Check printer settings.'}`,
          );
          return;
        }
        Alert.alert('Sale saved offline', `${formatShillings(sale.total)} recorded on this device.`);
      } else if (settings.receiptPrintingEnabled) {
        Alert.alert(
          'Sale saved offline',
          `${formatShillings(sale.total)} recorded on this device.`,
          [
            {
              text: 'Print receipt',
              onPress: () => {
                void printReceipt(receiptPayload, settings, user).catch((printError: unknown) => {
                  Alert.alert(
                    'Print failed',
                    printError instanceof Error ? printError.message : 'Check printer settings.',
                  );
                });
              },
            },
            { text: 'Done', style: 'cancel' },
          ],
        );
      } else {
        Alert.alert('Sale saved offline', `${formatShillings(sale.total)} recorded on this device.`);
      }
    } catch (caught) {
      setCheckoutError(caught instanceof Error ? caught.message : 'Could not save this sale.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppPage title="New sale" subtitle="Find products, add to cart, and check out offline">
        <Panel>
          <Text style={styles.checkoutTitle}>Checkout</Text>
          <Text style={styles.checkoutDetail}>
            {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatShillings(cartTotal)}
          </Text>
          <PrimaryButton
            label={cartCount > 0 ? 'Review cart and payment' : 'Cart is empty'}
            disabled={cartCount === 0}
            onPress={() => {
              setCheckoutError(null);
              setCartOpen(true);
            }}
          />
        </Panel>

        <TextField
          label="Search products"
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, category or variant"
          autoCapitalize="none"
        />
        <View style={styles.categoryRow}>
          {categories.map((item) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: item === category }}
              key={item}
              onPress={() => setCategory(item)}
              style={[styles.categoryChip, item === category && styles.categoryChipSelected]}>
              <Text style={[styles.categoryText, item === category && styles.categoryTextSelected]}>
                {item}
              </Text>
            </Pressable>
          ))}
        </View>

        {error ? <Text style={styles.errorText}>Products could not be loaded: {error}</Text> : null}
        {loading && products.length === 0 ? (
          <EmptyState title="Loading products" detail="Reading your offline inventory…" />
        ) : visibleProducts.length === 0 ? (
          <EmptyState
            title={search ? 'No matching products' : 'No products available'}
            detail={
              search
                ? 'Try another search.'
                : 'Add products in Products, then receive stock before starting a sale.'
            }
          />
        ) : (
          <View style={styles.productList}>
            {visibleProducts.map((product) => {
              const inCart = cart.find((line) => line.productId === product.id)?.quantity ?? 0;
              const available = Math.max(0, product.shopStock - inCart);
              return (
                <Panel key={product.id} style={styles.productCard}>
                  <View style={styles.productPhoto}>
                    {product.photoUri ? (
                      <Image
                        source={{ uri: product.photoUri }}
                        style={styles.productPhotoImage}
                        contentFit="cover"
                        cachePolicy="disk"
                      />
                    ) : (
                      <Text style={styles.productPhotoPlaceholder}>
                        {product.name.slice(0, 1).toUpperCase()}
                      </Text>
                    )}
                  </View>
                  <View style={styles.productInfo}>
                    <Text style={styles.productName}>{product.name}</Text>
                    <Text style={styles.productMeta}>
                      {product.category}{product.variant ? ` · ${product.variant}` : ''}
                    </Text>
                    <Text style={styles.productPrice}>{formatShillings(product.sellingPrice)}</Text>
                  </View>
                  <View style={styles.cartControl}>
                    <Text style={[styles.stockText, available === 0 && styles.outOfStock]}>
                      {available} left
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${product.name} to cart`}
                      disabled={available < 1}
                      onPress={() => addItem(product)}
                      style={[styles.addButton, available < 1 && styles.addButtonDisabled]}>
                      <Text style={styles.addButtonText}>{inCart > 0 ? `+ ${inCart}` : '＋ Add'}</Text>
                    </Pressable>
                  </View>
                </Panel>
              );
            })}
          </View>
        )}
      </AppPage>

      <FormSheet title="Cart and checkout" visible={cartOpen} onClose={() => setCartOpen(false)}>
        {cartItems.length === 0 ? (
          <EmptyState title="Cart is empty" detail="Add products from the catalog to continue." />
        ) : (
          <>
            <TextField
              label="Customer name"
              value={customerName}
              onChangeText={setCustomerName}
              placeholder="Customer full name"
              autoCapitalize="words"
            />
            <View style={styles.cartLines}>
              {cartItems.map((line) => (
                <View key={line.productId} style={styles.cartLine}>
                  <View style={styles.cartProduct}>
                    <Text style={styles.cartProductName}>{line.product.name}</Text>
                    <TextField
                      label="Unit price (Shs)"
                      value={line.unitPrice}
                      onChangeText={(value) =>
                        setCart((current) =>
                          current.map((item) =>
                            item.productId === line.productId ? { ...item, unitPrice: value } : item,
                          ),
                        )
                      }
                      keyboardType="number-pad"
                      placeholder="0"
                    />
                  </View>
                  <View style={styles.quantityControls}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove one ${line.product.name}`}
                      onPress={() => changeQuantity(line.product, -1)}
                      style={styles.quantityButton}>
                      <Text style={styles.quantityButtonText}>−</Text>
                    </Pressable>
                    <Text style={styles.quantityValue}>{line.quantity}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add one ${line.product.name}`}
                      disabled={line.quantity >= line.product.shopStock}
                      onPress={() => changeQuantity(line.product, 1)}
                      style={styles.quantityButton}>
                      <Text style={styles.quantityButtonText}>＋</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.lineTotal}>
                    {formatShillings((Number(line.unitPrice) || 0) * line.quantity)}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>{formatShillings(cartTotal)}</Text>
            </View>
            <Text style={styles.fieldLabel}>Payment method</Text>
            <ChoicePills
              value={paymentMethod}
              options={[
                { label: 'Cash', value: 'cash' },
                { label: 'Mobile money', value: 'mobile_money' },
                { label: 'Credit', value: 'credit' },
              ]}
              onChange={setPaymentMethod}
            />
            {paymentMethod === 'credit' ? (
              <>
                <TextField
                  label="Due date"
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="YYYY-MM-DD"
                />
                <Text style={styles.creditHint}>
                  This credit sale will automatically create a debtor balance.
                </Text>
              </>
            ) : null}
            {checkoutError ? <Text style={styles.errorText}>{checkoutError}</Text> : null}
            <PrimaryButton
              label={saving ? 'Saving sale…' : 'Complete sale'}
              disabled={saving || cartItems.length === 0 || !customerName.trim()}
              onPress={() => void finishSale()}
            />
            <SecondaryButton label="Continue shopping" onPress={() => setCartOpen(false)} />
          </>
        )}
      </FormSheet>
    </>
  );
}

const createStyles = (palette: AppPalette) => ({
  checkoutTitle: { color: palette.ink, fontSize: 14, fontWeight: '900' as const },
  checkoutDetail: { color: palette.muted, fontSize: 11, marginTop: 4, marginBottom: 12 },
  categoryRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 },
  categoryChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border },
  categoryChipSelected: { backgroundColor: palette.selected, borderColor: palette.primary },
  categoryText: { color: palette.muted, fontSize: 10, fontWeight: '700' as const },
  categoryTextSelected: { color: palette.primary },
  productList: { gap: 9 },
  productCard: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 9, padding: 13 },
  productPhoto: { width: 58, height: 58, borderRadius: 13, overflow: 'hidden' as const, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const },
  productPhotoImage: { width: '100%' as const, height: '100%' as const },
  productPhotoPlaceholder: { color: palette.primary, fontSize: 21, fontWeight: '900' as const },
  productInfo: { flex: 1 },
  productName: { color: palette.ink, fontSize: 13, fontWeight: '900' as const },
  productMeta: { color: palette.muted, fontSize: 10, marginTop: 4 },
  productPrice: { color: palette.primary, fontSize: 12, fontWeight: '900' as const, marginTop: 8 },
  cartControl: { alignItems: 'flex-end' as const, gap: 7 },
  stockText: { color: palette.muted, fontSize: 9, fontWeight: '700' as const },
  outOfStock: { color: palette.red },
  addButton: { backgroundColor: palette.primary, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  addButtonDisabled: { opacity: 0.4 },
  addButtonText: { color: palette.onPrimary, fontSize: 10, fontWeight: '900' as const },
  errorText: { color: palette.red, fontSize: 11, lineHeight: 16 },
  cartLines: { gap: 10 },
  cartLine: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, borderBottomWidth: 1, borderBottomColor: palette.border, paddingBottom: 10 },
  cartProduct: { flex: 1 },
  cartProductName: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  cartProductDetail: { color: palette.muted, fontSize: 9, marginTop: 3 },
  quantityControls: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  quantityButton: { width: 27, height: 27, borderRadius: 9, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const },
  quantityButtonText: { color: palette.primary, fontSize: 14, fontWeight: '900' as const },
  quantityValue: { color: palette.ink, fontSize: 11, fontWeight: '900' as const, minWidth: 16, textAlign: 'center' as const },
  lineTotal: { color: palette.ink, fontSize: 10, fontWeight: '900' as const, minWidth: 65, textAlign: 'right' as const },
  totalRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.border },
  totalLabel: { color: palette.ink, fontSize: 14, fontWeight: '900' as const },
  totalValue: { color: palette.primary, fontSize: 16, fontWeight: '900' as const },
  fieldLabel: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  creditHint: { color: palette.muted, fontSize: 10, lineHeight: 15 },
});
