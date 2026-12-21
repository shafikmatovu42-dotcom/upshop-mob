import { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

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
import {
  addProduct,
  getProducts,
  Product,
  ProductInput,
  PurchaseInput,
  recordPurchase,
  SalePaymentMethod,
} from '@/lib/local-database';
import { useScreenData } from '@/hooks/use-screen-data';
import { useAuth } from '@/lib/auth-context';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

const emptyProductForm: ProductInput = {
  name: '',
  category: 'General',
  variant: '',
  photoData: null,
  shopStock: 0,
  warehouseStock: 0,
  lowStockThreshold: 5,
  costPrice: 0,
  sellingPrice: 0,
};

const MAX_PRODUCT_PHOTO_BYTES = 5 * 1024 * 1024;
const PRODUCT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

const emptyPurchaseForm = {
  productId: '',
  supplierName: '',
  supplierContact: '',
  quantity: '',
  unitCost: '',
  destination: 'warehouse' as 'shop' | 'warehouse',
  paymentMode: 'cash' as SalePaymentMethod,
  amountPaid: '0',
  initialPaymentMethod: 'cash' as PurchaseInput['initialPaymentMethod'],
  dueDate: '',
  note: '',
};

function numberValue(value: string): number {
  return Number(value.trim()) || 0;
}

export default function ProductsScreen() {
  const { catalogRevision, syncNow } = useAuth();
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [addOpen, setAddOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [purchaseForm, setPurchaseForm] = useState(emptyPurchaseForm);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadProducts = useCallback(() => getProducts(), []);
  const { data: products, loading, error, refresh } = useScreenData<Product[]>(
    loadProducts,
    [],
    catalogRevision,
  );

  const chooseProductPhoto = async () => {
    setActionError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset.base64) throw new Error('Could not read the selected photo.');
      const mimeType = Platform.OS === 'web' ? asset.mimeType ?? 'image/jpeg' : 'image/jpeg';
      if (!PRODUCT_PHOTO_TYPES.includes(mimeType)) {
        throw new Error('Choose a JPEG, PNG, WebP, or AVIF photo.');
      }
      const padding = asset.base64.endsWith('==') ? 2 : asset.base64.endsWith('=') ? 1 : 0;
      const size = Math.floor((asset.base64.length * 3) / 4) - padding;
      if (size > MAX_PRODUCT_PHOTO_BYTES) {
        throw new Error('Product photos must be 5 MiB or smaller.');
      }

      setProductForm((current) => ({
        ...current,
        photoData: `data:${mimeType};base64,${asset.base64}`,
      }));
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not select this photo.');
    }
  };

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((product) => product.category))).sort()],
    [products],
  );
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory = category === 'All' || product.category === category;
      const matchesQuery =
        !query ||
        `${product.name} ${product.variant} ${product.category}`.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [category, products, search]);
  const lowStockCount = products.filter(
    (product) => product.shopStock <= product.lowStockThreshold,
  ).length;
  const totalStock = products.reduce(
    (total, product) => total + product.shopStock + product.warehouseStock,
    0,
  );
  const bestSellerId = products.reduce<Product | null>(
    (best, product) => (!best || product.soldQuantity > best.soldQuantity ? product : best),
    null,
  )?.id;

  const closeAddForm = () => {
    setAddOpen(false);
    setActionError(null);
  };

  const submitProduct = async () => {
    setSaving(true);
    setActionError(null);
    try {
      await addProduct({
        ...productForm,
        shopStock: numberValue(String(productForm.shopStock)),
        warehouseStock: numberValue(String(productForm.warehouseStock)),
        lowStockThreshold: numberValue(String(productForm.lowStockThreshold)),
        costPrice: numberValue(String(productForm.costPrice)),
        sellingPrice: numberValue(String(productForm.sellingPrice)),
      });
      setProductForm(emptyProductForm);
      setAddOpen(false);
      await refresh();
      void syncNow();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not save this product.');
    } finally {
      setSaving(false);
    }
  };

  const openReceiveForm = (productId?: string) => {
    setPurchaseForm({ ...emptyPurchaseForm, productId: productId ?? products[0]?.id ?? '' });
    setActionError(null);
    setReceiveOpen(true);
  };

  const submitPurchase = async () => {
    setSaving(true);
    setActionError(null);
    try {
      await recordPurchase({
        ...purchaseForm,
        quantity: numberValue(purchaseForm.quantity),
        unitCost: numberValue(purchaseForm.unitCost),
        amountPaid: numberValue(purchaseForm.amountPaid),
        dueDate: purchaseForm.dueDate.trim() || null,
      });
      setReceiveOpen(false);
      setPurchaseForm(emptyPurchaseForm);
      await refresh();
      void syncNow();
      Alert.alert(
        'Stock received',
        purchaseForm.paymentMode === 'credit'
          ? 'Stock and the supplier balance were saved offline.'
          : 'Stock was saved offline.',
      );
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not record this purchase.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppPage
        title="Products"
        subtitle="Shop and warehouse inventory saved locally">
        <Panel>
          <SectionHeading title="Inventory overview" detail="Check stock, value, and best sellers." />
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{products.length}</Text>
              <Text style={styles.statLabel}>Products</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{totalStock.toLocaleString()}</Text>
              <Text style={styles.statLabel}>Units in stock</Text>
            </View>
            <View style={styles.stat}>
              <Text style={[styles.statValue, lowStockCount > 0 && styles.warningText]}>
                {lowStockCount}
              </Text>
              <Text style={styles.statLabel}>Low stock</Text>
            </View>
          </View>
        </Panel>

        <View style={styles.actions}>
          <PrimaryButton label="＋ Add product" onPress={() => setAddOpen(true)} style={styles.actionButton} />
          <SecondaryButton
            label="Receive stock"
            disabled={products.length === 0}
            onPress={() => openReceiveForm()}
            style={styles.actionButton}
          />
        </View>

        <TextField
          label="Search products"
          value={search}
          onChangeText={setSearch}
          placeholder="Name, category or variant"
          autoCapitalize="none"
        />
        <ChoicePills
          value={category}
          options={categories.map((item) => ({ label: item, value: item }))}
          onChange={setCategory}
        />

        {error ? <Text style={styles.errorText}>Could not load products: {error}</Text> : null}
        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        {loading && products.length === 0 ? (
          <EmptyState title="Loading inventory" detail="Opening your local product database…" />
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            title={search || category !== 'All' ? 'No matching products' : 'No products yet'}
            detail={
              search || category !== 'All'
                ? 'Try another search or category.'
                : 'Add a product to start building inventory, then receive stock or make a sale.'
            }
          />
        ) : (
          <View style={styles.productList}>
            {filteredProducts.map((product) => {
              const isLow = product.shopStock <= product.lowStockThreshold;
              return (
                <Panel key={product.id} style={styles.productCard}>
                  <View style={styles.productHeading}>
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
                    <View style={styles.productTitleArea}>
                      <Text style={styles.productName}>{product.name}</Text>
                      <Text style={styles.productMeta}>
                        {product.category}{product.variant ? ` · ${product.variant}` : ''}
                      </Text>
                    </View>
                    {product.id === bestSellerId && product.soldQuantity > 0 ? (
                      <Text style={styles.bestSeller}>BEST SELLER</Text>
                    ) : null}
                  </View>
                  <View style={styles.stockRow}>
                    <View style={styles.stockCell}>
                      <Text style={styles.stockLabel}>Shop</Text>
                      <Text style={[styles.stockValue, isLow && styles.warningText]}>
                        {product.shopStock}
                      </Text>
                    </View>
                    <View style={styles.stockCell}>
                      <Text style={styles.stockLabel}>Warehouse</Text>
                      <Text style={styles.stockValue}>{product.warehouseStock}</Text>
                    </View>
                    <View style={styles.stockCell}>
                      <Text style={styles.stockLabel}>Sold</Text>
                      <Text style={styles.stockValue}>{product.soldQuantity}</Text>
                    </View>
                  </View>
                  <View style={styles.productFooter}>
                    <View>
                      <Text style={styles.stockLabel}>Selling price</Text>
                      <Text style={styles.price}>{formatShillings(product.sellingPrice)}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openReceiveForm(product.id)}
                      style={styles.receiveLink}>
                      <Text style={styles.receiveLinkText}>＋ Receive stock</Text>
                    </Pressable>
                  </View>
                </Panel>
              );
            })}
          </View>
        )}
      </AppPage>

      <FormSheet title="Add product" visible={addOpen} onClose={closeAddForm}>
        <View style={styles.photoPicker}>
          <View style={styles.photoPreview}>
            {productForm.photoData ? (
              <Image
                source={{ uri: productForm.photoData }}
                style={styles.photoPreviewImage}
                contentFit="cover"
              />
            ) : (
              <Text style={styles.photoPreviewPlaceholder}>PHOTO</Text>
            )}
          </View>
          <View style={styles.photoPickerActions}>
            <Text style={styles.formLabel}>Product photo</Text>
            <SecondaryButton
              label={productForm.photoData ? 'Change photo' : 'Choose photo'}
              onPress={() => void chooseProductPhoto()}
            />
            {productForm.photoData ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setProductForm((current) => ({ ...current, photoData: null }))}>
                <Text style={styles.removePhoto}>Remove photo</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <TextField
          label="Product name"
          value={productForm.name}
          onChangeText={(name) => setProductForm((current) => ({ ...current, name }))}
          placeholder="e.g. Cotton T-shirt"
          autoCapitalize="words"
        />
        <TextField
          label="Category"
          value={productForm.category}
          onChangeText={(category) => setProductForm((current) => ({ ...current, category }))}
          placeholder="General"
        />
        <TextField
          label="Variant / type (optional)"
          value={productForm.variant}
          onChangeText={(variant) => setProductForm((current) => ({ ...current, variant }))}
          placeholder="e.g. Medium, Black"
        />
        <TextField
          label="Selling price (Shs)"
          value={String(productForm.sellingPrice)}
          onChangeText={(value) =>
            setProductForm((current) => ({ ...current, sellingPrice: numberValue(value) }))
          }
          keyboardType="number-pad"
        />
        <TextField
          label="Buying / cost price (Shs)"
          value={String(productForm.costPrice)}
          onChangeText={(value) =>
            setProductForm((current) => ({ ...current, costPrice: numberValue(value) }))
          }
          keyboardType="number-pad"
        />
        <View style={styles.formRow}>
          <TextField
            label="Shop stock"
            value={String(productForm.shopStock)}
            onChangeText={(value) =>
              setProductForm((current) => ({ ...current, shopStock: numberValue(value) }))
            }
            keyboardType="number-pad"
            style={styles.halfField}
          />
          <TextField
            label="Warehouse stock"
            value={String(productForm.warehouseStock)}
            onChangeText={(value) =>
              setProductForm((current) => ({ ...current, warehouseStock: numberValue(value) }))
            }
            keyboardType="number-pad"
            style={styles.halfField}
          />
        </View>
        <TextField
          label="Low-stock alert at"
          value={String(productForm.lowStockThreshold)}
          onChangeText={(value) =>
            setProductForm((current) => ({ ...current, lowStockThreshold: numberValue(value) }))
          }
          keyboardType="number-pad"
        />
        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        <PrimaryButton label={saving ? 'Saving…' : 'Save product'} disabled={saving} onPress={() => void submitProduct()} />
      </FormSheet>

      <FormSheet
        title="Receive stock"
        visible={receiveOpen}
        onClose={() => {
          setReceiveOpen(false);
          setActionError(null);
        }}>
        <SectionHeading title="Stock purchase" detail="Receiving stock updates inventory immediately. Credit purchases also create a creditor account." />
        <Text style={styles.formLabel}>Product</Text>
        <View style={styles.productPicker}>
          {products.map((product) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: purchaseForm.productId === product.id }}
              key={product.id}
              onPress={() => setPurchaseForm((current) => ({ ...current, productId: product.id }))}
              style={[
                styles.productChoice,
                purchaseForm.productId === product.id && styles.productChoiceSelected,
              ]}>
              <Text style={[
                styles.productChoiceText,
                purchaseForm.productId === product.id && styles.productChoiceTextSelected,
              ]}>
                {product.name}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextField
          label="Supplier name"
          value={purchaseForm.supplierName}
          onChangeText={(supplierName) => setPurchaseForm((current) => ({ ...current, supplierName }))}
          placeholder="Supplier or shop"
        />
        <TextField
          label="Supplier phone (optional)"
          value={purchaseForm.supplierContact}
          onChangeText={(supplierContact) =>
            setPurchaseForm((current) => ({ ...current, supplierContact }))
          }
          keyboardType="phone-pad"
        />
        <View style={styles.formRow}>
          <TextField
            label="Quantity"
            value={purchaseForm.quantity}
            onChangeText={(quantity) => setPurchaseForm((current) => ({ ...current, quantity }))}
            keyboardType="number-pad"
            style={styles.halfField}
          />
          <TextField
            label="Cost per unit (Shs)"
            value={purchaseForm.unitCost}
            onChangeText={(unitCost) => setPurchaseForm((current) => ({ ...current, unitCost }))}
            keyboardType="number-pad"
            style={styles.halfField}
          />
        </View>
        <Text style={styles.formLabel}>Add units to</Text>
        <ChoicePills
          value={purchaseForm.destination}
          options={[
            { label: 'Warehouse', value: 'warehouse' },
            { label: 'Shop', value: 'shop' },
          ]}
          onChange={(destination) => setPurchaseForm((current) => ({ ...current, destination }))}
        />
        <Text style={styles.formLabel}>Payment type</Text>
        <ChoicePills
          value={purchaseForm.paymentMode}
          options={[
            { label: 'Cash', value: 'cash' },
            { label: 'Mobile money', value: 'mobile_money' },
            { label: 'Credit', value: 'credit' },
          ]}
          onChange={(paymentMode) => setPurchaseForm((current) => ({ ...current, paymentMode }))}
        />
        {purchaseForm.paymentMode === 'credit' ? (
          <>
            <TextField
              label="Initial amount paid (Shs)"
              value={purchaseForm.amountPaid}
              onChangeText={(amountPaid) => setPurchaseForm((current) => ({ ...current, amountPaid }))}
              keyboardType="number-pad"
            />
            {numberValue(purchaseForm.amountPaid) > 0 ? (
              <>
                <Text style={styles.formLabel}>Initial payment method</Text>
                <ChoicePills
                  value={purchaseForm.initialPaymentMethod}
                  options={[
                    { label: 'Cash', value: 'cash' },
                    { label: 'Mobile money', value: 'mobile_money' },
                    { label: 'Bank transfer', value: 'bank_transfer' },
                  ]}
                  onChange={(initialPaymentMethod) =>
                    setPurchaseForm((current) => ({ ...current, initialPaymentMethod }))
                  }
                />
              </>
            ) : null}
            <TextField
              label="Due date (optional)"
              value={purchaseForm.dueDate}
              onChangeText={(dueDate) => setPurchaseForm((current) => ({ ...current, dueDate }))}
              placeholder="YYYY-MM-DD"
            />
          </>
        ) : null}
        <TextField
          label="Note (optional)"
          value={purchaseForm.note}
          onChangeText={(note) => setPurchaseForm((current) => ({ ...current, note }))}
          multiline
          placeholder="Purchase details"
        />
        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
        <PrimaryButton
          label={saving ? 'Saving…' : 'Save stock purchase'}
          disabled={saving || products.length === 0}
          onPress={() => void submitPurchase()}
        />
      </FormSheet>
    </>
  );
}

const createStyles = (palette: AppPalette) => ({
  statsRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 8, marginTop: 13 },
  stat: { flex: 1, backgroundColor: palette.subtle, borderRadius: 12, padding: 11 },
  statValue: { color: palette.ink, fontSize: 17, fontWeight: '900' as const },
  statLabel: { color: palette.muted, fontSize: 9, marginTop: 4 },
  warningText: { color: palette.red },
  actions: { flexDirection: 'row' as const, gap: 8 },
  actionButton: { flex: 1 },
  productList: { gap: 10 },
  productCard: { padding: 13 },
  productHeading: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  productPhoto: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' as const, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const },
  productPhotoImage: { width: '100%' as const, height: '100%' as const },
  productPhotoPlaceholder: { color: palette.primary, fontSize: 20, fontWeight: '900' as const },
  productTitleArea: { flex: 1 },
  productName: { color: palette.ink, fontSize: 14, fontWeight: '900' as const },
  productMeta: { color: palette.muted, fontSize: 10, marginTop: 4 },
  bestSeller: { color: palette.green, backgroundColor: palette.successBackground, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 5, fontSize: 8, fontWeight: '900' as const },
  stockRow: { flexDirection: 'row' as const, gap: 8, paddingVertical: 13, marginTop: 10, borderTopWidth: 1, borderTopColor: palette.border, borderBottomWidth: 1, borderBottomColor: palette.border },
  stockCell: { flex: 1 },
  stockLabel: { color: palette.muted, fontSize: 9, fontWeight: '700' as const },
  stockValue: { color: palette.ink, fontSize: 14, fontWeight: '900' as const, marginTop: 4 },
  productFooter: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingTop: 11 },
  price: { color: palette.primary, fontSize: 13, fontWeight: '900' as const, marginTop: 3 },
  receiveLink: { paddingVertical: 7, paddingHorizontal: 9, borderRadius: 10, backgroundColor: palette.selected },
  receiveLinkText: { color: palette.primary, fontSize: 10, fontWeight: '800' as const },
  formRow: { flexDirection: 'row' as const, gap: 9 },
  photoPicker: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, marginBottom: 4 },
  photoPreview: { width: 82, height: 82, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const },
  photoPreviewImage: { width: '100%' as const, height: '100%' as const },
  photoPreviewPlaceholder: { color: palette.primary, fontSize: 10, fontWeight: '900' as const },
  photoPickerActions: { flex: 1, gap: 7 },
  removePhoto: { color: palette.red, fontSize: 11, fontWeight: '800' as const },
  halfField: { flex: 1 },
  formLabel: { color: palette.ink, fontSize: 11, fontWeight: '800' as const, marginBottom: -5 },
  productPicker: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 },
  productChoice: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  productChoiceSelected: { backgroundColor: palette.selected, borderColor: palette.primary },
  productChoiceText: { color: palette.muted, fontSize: 10, fontWeight: '700' as const },
  productChoiceTextSelected: { color: palette.primary },
  errorText: { color: palette.red, fontSize: 11, lineHeight: 16 },
});
