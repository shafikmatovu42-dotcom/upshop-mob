import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const LEGACY_DATABASE_NAME = 'upshop-mobile.db';
const BUSINESS_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const databasePromises = new Map<string, Promise<SQLite.SQLiteDatabase>>();
let activeBusinessId: string | null = null;
let webUnloadRegistered = false;

function isWebOpfsLockError(caught: unknown): boolean {
  const message = caught instanceof Error ? caught.message : String(caught);
  return (
    message.includes('createSyncAccessHandle') ||
    message.includes('Access Handles cannot be created') ||
    message.includes('NoModificationAllowedError')
  );
}

function registerWebDatabaseCleanup(): void {
  if (Platform.OS !== 'web' || webUnloadRegistered) return;
  if (typeof globalThis.addEventListener !== 'function') return;
  webUnloadRegistered = true;

  const closeAll = () => {
    const entries = Array.from(databasePromises.entries());
    databasePromises.clear();
    for (const [, dbPromise] of entries) {
      void dbPromise
        .then((database) => database.closeAsync())
        .catch(() => undefined);
    }
  };

  globalThis.addEventListener('pagehide', closeAll);
  globalThis.addEventListener('beforeunload', closeAll);
}

async function openDatabaseWithRetry(databaseName: string): Promise<SQLite.SQLiteDatabase> {
  if (Platform.OS !== 'web') {
    return SQLite.openDatabaseAsync(databaseName);
  }

  registerWebDatabaseCleanup();
  const retryDelaysMs = [200, 400, 800];
  let lastError: unknown;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    try {
      return await SQLite.openDatabaseAsync(databaseName);
    } catch (caught) {
      lastError = caught;
      if (!isWebOpfsLockError(caught) || attempt === retryDelaysMs.length) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
    }
  }

  if (isWebOpfsLockError(lastError)) {
    throw new Error(
      'Another browser tab or window already has the local database open. Close any other open tab of this app and tap Try again.',
    );
  }
  throw lastError;
}

export type PaymentMethod = 'cash' | 'mobile_money' | 'bank_transfer';
export type SalePaymentMethod = 'cash' | 'mobile_money' | 'credit';
export type AccountKind = 'debtor' | 'creditor';

export type Product = {
  id: string;
  name: string;
  category: string;
  variant: string;
  photoUri: string | null;
  photoData: string | null;
  imagePath: string | null;
  photoUrl: string | null;
  shopStock: number;
  warehouseStock: number;
  lowStockThreshold: number;
  costPrice: number;
  sellingPrice: number;
  soldQuantity: number;
  createdAt: string;
  updatedAt: string;
};

export type AccountRecord = {
  id: string;
  name: string;
  contact: string;
  description: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  createdAt: string;
  dueDate: string | null;
  note: string;
  sourceId: string | null;
};

export type PrinterConnectionMode = 'system' | 'bluetooth' | 'network';

export type StoreSettings = {
  businessName: string;
  ownerName: string;
  location: string;
  weeklyTarget: number;
  receiptPrintingEnabled: boolean;
  printerConnection: PrinterConnectionMode;
  printerName: string;
  printerIp: string;
  receiptPaperWidth: '58mm' | '80mm';
  receiptHeaderTitle: string;
  receiptPhone: string;
  receiptSubtitle: string;
  receiptFooterNote: string;
  receiptShowCustomer: boolean;
  receiptShowCashier: boolean;
  receiptAutoPrint: boolean;
};

export type ThemePreference = 'system' | 'light' | 'dark';

export type DashboardSummary = {
  cashRevenue: number;
  creditOutstanding: number;
  weeklyTarget: number;
  progressPercent: number;
  productCount: number;
  totalStock: number;
  lowStockCount: number;
  salesCount: number;
};

export type RecentSale = {
  id: string;
  customerName: string;
  paymentMethod: SalePaymentMethod;
  total: number;
  itemCount: number;
  createdAt: string;
};

export type SaleItemInput = {
  productId: string;
  quantity: number;
  unitPrice?: number;
};

export type SaleReturnItem = {
  productId: string;
  productName: string;
  quantity: number;
  returnedQuantity: number;
  unitPrice: number;
};

export type ReturnableSale = {
  id: string;
  customerName: string;
  paymentMethod: SalePaymentMethod;
  total: number;
  createdAt: string;
  items: SaleReturnItem[];
};

export type LedgerEntry = {
  id: string;
  kind: 'inflow' | 'expense';
  title: string;
  category: string;
  amount: number;
  createdAt: string;
  note: string;
};

export type ManagementActivity = LedgerEntry & {
  source: 'manual' | 'sale' | 'payment';
};

export type ProductLoan = {
  id: string;
  direction: 'lent' | 'borrowed';
  counterparty: string;
  location: string;
  productId: string;
  productName: string;
  quantity: number;
  returnedQuantity: number;
  dueDate: string | null;
  createdAt: string;
};

export type ManagementSummary = {
  inflows: number;
  expenses: number;
  lent: number;
  retrieved: number;
  borrowed: number;
  returnedToSupplier: number;
  trend: {
    day: string;
    inflows: number;
    expenses: number;
    lent: number;
    borrowed: number;
  }[];
};

export type PurchaseInput = {
  productId: string;
  supplierName: string;
  supplierContact: string;
  quantity: number;
  unitCost: number;
  destination: 'shop' | 'warehouse';
  paymentMode: SalePaymentMethod;
  amountPaid: number;
  initialPaymentMethod: PaymentMethod;
  dueDate: string | null;
  note: string;
};

export type ProductInput = {
  name: string;
  category: string;
  variant: string;
  photoData?: string | null;
  shopStock: number;
  warehouseStock: number;
  lowStockThreshold: number;
  costPrice: number;
  sellingPrice: number;
};

export type SettingsInput = StoreSettings;

export type PendingChange = {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  payload: string;
  created_at: string;
  last_error: string | null;
};

export type SyncEntityType =
  | 'sale'
  | 'debtor'
  | 'debtor_payment'
  | 'creditor'
  | 'creditor_payment'
  | 'purchase';

export type CloudBusinessRecord = {
  business_id: string;
  entity_type: SyncEntityType;
  entity_id: string;
  payload: Record<string, unknown>;
  updated_at: string;
  is_deleted: boolean;
};

export type CloudProduct = {
  id: string;
  name: string;
  category: string;
  type: string;
  image_path: string | null;
  photo_url: string | null;
  price: number;
  buying_price: number;
  shop_stock: number;
  warehouse_stock: number;
  min_stock_level: number;
  created_at: string;
  updated_at: string;
};

export const DEFAULT_SETTINGS: StoreSettings = {
  businessName: 'UPSHOP Enterprise',
  ownerName: '',
  location: '',
  weeklyTarget: 0,
  receiptPrintingEnabled: false,
  printerConnection: 'bluetooth',
  printerName: '',
  printerIp: '',
  receiptPaperWidth: '58mm',
  receiptHeaderTitle: 'SALES RECEIPT',
  receiptPhone: '',
  receiptSubtitle: '',
  receiptFooterNote: 'Thank you for your business!',
  receiptShowCustomer: true,
  receiptShowCashier: true,
  receiptAutoPrint: false,
};

type ProductRow = {
  id: string;
  name: string;
  category: string;
  variant: string;
  photo_data: string | null;
  image_path: string | null;
  photo_url: string | null;
  shop_stock: number;
  warehouse_stock: number;
  low_stock_threshold: number;
  cost_price: number;
  selling_price: number;
  sold_quantity: number;
  created_at: string;
  updated_at: string;
};

type AccountRow = {
  id: string;
  name: string;
  contact: string | null;
  description: string | null;
  total_amount: number;
  amount_paid: number;
  created_at: string;
  due_date: string | null;
  note: string | null;
  source_id: string | null;
};

type RecentSaleRow = {
  id: string;
  customer_name: string;
  payment_method: SalePaymentMethod;
  total: number;
  item_count: number;
  created_at: string;
};

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} must be a whole number greater than zero.`);
  }
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a whole number and cannot be negative.`);
  }
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    variant: row.variant,
    photoUri: row.photo_data ?? row.photo_url ?? null,
    photoData: row.photo_data,
    imagePath: row.image_path,
    photoUrl: row.photo_url,
    shopStock: Number(row.shop_stock),
    warehouseStock: Number(row.warehouse_stock),
    lowStockThreshold: Number(row.low_stock_threshold),
    costPrice: Number(row.cost_price),
    sellingPrice: Number(row.selling_price),
    soldQuantity: Number(row.sold_quantity ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAccount(row: AccountRow): AccountRecord {
  const totalAmount = Number(row.total_amount);
  const amountPaid = Number(row.amount_paid);
  return {
    id: row.id,
    name: row.name,
    contact: row.contact ?? '',
    description: row.description ?? '',
    totalAmount,
    amountPaid,
    balance: Math.max(0, totalAmount - amountPaid),
    createdAt: row.created_at,
    dueDate: row.due_date,
    note: row.note ?? '',
    sourceId: row.source_id,
  };
}

async function enqueueChange(
  database: SQLite.SQLiteDatabase,
  entityType: string,
  entityId: string,
  payload: unknown,
): Promise<void> {
  await database.runAsync(
    `INSERT INTO sync_outbox (id, entity_type, entity_id, operation, payload, created_at)
     VALUES (?, ?, ?, 'upsert', ?, ?)`,
    createId(),
    entityType,
    entityId,
    JSON.stringify(payload),
    nowIso(),
  );
}

async function withDatabaseTransaction(
  database: SQLite.SQLiteDatabase,
  task: (transaction: SQLite.SQLiteDatabase) => Promise<void>,
): Promise<void> {
  if (Platform.OS === 'web') {
    await database.withTransactionAsync(() => task(database));
    return;
  }
  await database.withExclusiveTransactionAsync(task);
}

export async function getDatabase(businessId: string | null = activeBusinessId): Promise<SQLite.SQLiteDatabase> {
  const databaseName = businessId
    ? `upshop-${businessId}.db`
    : LEGACY_DATABASE_NAME;
  let databasePromise = databasePromises.get(databaseName);
  if (!databasePromise) {
    databasePromise = (async () => {
      const database = await openDatabaseWithRetry(databaseName);
      const journalPragma = Platform.OS === 'web' ? '' : 'PRAGMA journal_mode = WAL;';
      await database.execAsync(`
        PRAGMA foreign_keys = ON;
        ${journalPragma}

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'General',
          variant TEXT NOT NULL DEFAULT '',
          photo_data TEXT,
          image_path TEXT,
          photo_url TEXT,
          shop_stock INTEGER NOT NULL DEFAULT 0 CHECK (shop_stock >= 0),
          warehouse_stock INTEGER NOT NULL DEFAULT 0 CHECK (warehouse_stock >= 0),
          low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
          cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
          selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sales (
          id TEXT PRIMARY KEY NOT NULL,
          customer_name TEXT NOT NULL,
          payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'mobile_money', 'credit')),
          total INTEGER NOT NULL CHECK (total >= 0),
          amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
          created_at TEXT NOT NULL,
          due_date TEXT,
          note TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS sale_items (
          id TEXT PRIMARY KEY NOT NULL,
          sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          product_id TEXT NOT NULL REFERENCES products(id),
          product_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
          line_total INTEGER NOT NULL CHECK (line_total >= 0)
        );

        CREATE TABLE IF NOT EXISTS debtor_accounts (
          id TEXT PRIMARY KEY NOT NULL,
          customer_name TEXT NOT NULL,
          contact TEXT NOT NULL DEFAULT '',
          total_amount INTEGER NOT NULL CHECK (total_amount > 0),
          amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
          created_at TEXT NOT NULL,
          due_date TEXT,
          note TEXT NOT NULL DEFAULT '',
          source_sale_id TEXT REFERENCES sales(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS debtor_payments (
          id TEXT PRIMARY KEY NOT NULL,
          debtor_id TEXT NOT NULL REFERENCES debtor_accounts(id) ON DELETE CASCADE,
          amount INTEGER NOT NULL CHECK (amount > 0),
          payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'mobile_money', 'bank_transfer')),
          paid_at TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS creditor_accounts (
          id TEXT PRIMARY KEY NOT NULL,
          supplier_name TEXT NOT NULL,
          contact TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          total_amount INTEGER NOT NULL CHECK (total_amount > 0),
          amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
          created_at TEXT NOT NULL,
          due_date TEXT,
          note TEXT NOT NULL DEFAULT '',
          source_purchase_id TEXT
        );

        CREATE TABLE IF NOT EXISTS creditor_payments (
          id TEXT PRIMARY KEY NOT NULL,
          creditor_id TEXT NOT NULL REFERENCES creditor_accounts(id) ON DELETE CASCADE,
          amount INTEGER NOT NULL CHECK (amount > 0),
          payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'mobile_money', 'bank_transfer')),
          paid_at TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS purchases (
          id TEXT PRIMARY KEY NOT NULL,
          product_id TEXT NOT NULL REFERENCES products(id),
          product_name TEXT NOT NULL,
          supplier_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0),
          total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
          amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
          payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'mobile_money', 'credit')),
          destination TEXT NOT NULL CHECK (destination IN ('shop', 'warehouse')),
          created_at TEXT NOT NULL,
          due_date TEXT,
          note TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS management_entries (
          id TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('inflow', 'expense')),
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT '',
          amount INTEGER NOT NULL CHECK (amount > 0),
          created_at TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS product_loans (
          id TEXT PRIMARY KEY NOT NULL,
          direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
          counterparty TEXT NOT NULL,
          location TEXT NOT NULL DEFAULT '',
          product_id TEXT NOT NULL,
          product_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          returned_quantity INTEGER NOT NULL DEFAULT 0 CHECK (returned_quantity >= 0),
          due_date TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS product_loan_events (
          id TEXT PRIMARY KEY NOT NULL,
          loan_id TEXT NOT NULL REFERENCES product_loans(id) ON DELETE CASCADE,
          direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
          action TEXT NOT NULL CHECK (action IN ('created', 'returned')),
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          occurred_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sale_returns (
          id TEXT PRIMARY KEY NOT NULL,
          sale_id TEXT NOT NULL REFERENCES sales(id),
          product_id TEXT NOT NULL,
          product_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          amount INTEGER NOT NULL CHECK (amount >= 0),
          reason TEXT NOT NULL DEFAULT '',
          stock_status TEXT NOT NULL CHECK (stock_status IN ('reinstated', 'discarded')),
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          setting_key TEXT PRIMARY KEY NOT NULL,
          setting_value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sync_outbox (
          id TEXT PRIMARY KEY NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL,
          payload TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_error TEXT
        );

        CREATE INDEX IF NOT EXISTS sales_created_at_idx ON sales(created_at);
        CREATE INDEX IF NOT EXISTS debtor_due_date_idx ON debtor_accounts(due_date);
        CREATE INDEX IF NOT EXISTS creditor_due_date_idx ON creditor_accounts(due_date);
        CREATE INDEX IF NOT EXISTS sync_outbox_created_at_idx ON sync_outbox(created_at);
        CREATE INDEX IF NOT EXISTS management_entries_created_at_idx ON management_entries(created_at);
        CREATE INDEX IF NOT EXISTS product_loans_created_at_idx ON product_loans(created_at);
        CREATE INDEX IF NOT EXISTS sale_returns_sale_id_idx ON sale_returns(sale_id);
      `);
      const outboxColumns = await database.getAllAsync<{ name: string }>(
        'PRAGMA table_info(sync_outbox)',
      );
      if (!outboxColumns.some((column) => column.name === 'last_error')) {
        await database.execAsync('ALTER TABLE sync_outbox ADD COLUMN last_error TEXT');
      }
      const productColumns = await database.getAllAsync<{ name: string }>(
        'PRAGMA table_info(products)',
      );
      for (const columnName of ['photo_data', 'image_path', 'photo_url']) {
        if (!productColumns.some((column) => column.name === columnName)) {
          await database.execAsync(`ALTER TABLE products ADD COLUMN ${columnName} TEXT`);
        }
      }
      return database;
    })().catch((error: unknown) => {
      databasePromises.delete(databaseName);
      throw error;
    });
    databasePromises.set(databaseName, databasePromise);
  }

  return databasePromise;
}

export function setActiveBusinessId(businessId: string | null): void {
  if (businessId !== null && !BUSINESS_ID_PATTERN.test(businessId)) {
    throw new Error('The signed-in account does not have a valid business ID.');
  }
  activeBusinessId = businessId;
}

export function getActiveBusinessId(): string | null {
  return activeBusinessId;
}

export async function getProducts(search = ''): Promise<Product[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const rows = await database.getAllAsync<ProductRow>(
    `SELECT p.*,
            COALESCE(SUM(si.quantity), 0) AS sold_quantity
     FROM products p
     LEFT JOIN sale_items si ON si.product_id = p.id
     WHERE ? = ''
        OR lower(p.name) LIKE '%' || ? || '%'
        OR lower(p.category) LIKE '%' || ? || '%'
        OR lower(p.variant) LIKE '%' || ? || '%'
     GROUP BY p.id
     ORDER BY p.name COLLATE NOCASE, p.variant COLLATE NOCASE`,
    query,
    query,
    query,
    query,
  );
  return rows.map(mapProduct);
}

export async function getProductForSync(id: string, businessId?: string): Promise<Product | null> {
  const database = await getDatabase(businessId);
  const row = await database.getFirstAsync<ProductRow>(
    `SELECT p.*, 0 AS sold_quantity
     FROM products p
     WHERE p.id = ?`,
    id,
  );
  return row ? mapProduct(row) : null;
}

export async function getPendingChanges(businessId?: string): Promise<PendingChange[]> {
  const database = await getDatabase(businessId);
  return database.getAllAsync<PendingChange>(
    'SELECT * FROM sync_outbox ORDER BY created_at, id',
  );
}

export async function removePendingChange(id: string, businessId?: string): Promise<void> {
  const database = await getDatabase(businessId);
  await database.runAsync('DELETE FROM sync_outbox WHERE id = ?', id);
}

export async function setPendingChangeError(
  id: string,
  message: string,
  businessId?: string,
): Promise<void> {
  const database = await getDatabase(businessId);
  await database.runAsync('UPDATE sync_outbox SET last_error = ? WHERE id = ?', message, id);
}

export async function applyCloudProducts(
  products: CloudProduct[],
  businessId?: string,
): Promise<void> {
  const database = await getDatabase(businessId);
  await withDatabaseTransaction(database, async (transaction) => {
    for (const product of products) {
      const localChange = await transaction.getFirstAsync<{ id: string }>(
        `SELECT id FROM sync_outbox
         WHERE entity_type = 'product' AND entity_id = ?
         LIMIT 1`,
        product.id,
      );
      if (localChange) continue;

      await transaction.runAsync(
        `INSERT INTO products
         (id, name, category, variant, shop_stock, warehouse_stock, low_stock_threshold,
          cost_price, selling_price, created_at, updated_at, image_path, photo_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           category = excluded.category,
           variant = excluded.variant,
           shop_stock = excluded.shop_stock,
           warehouse_stock = excluded.warehouse_stock,
           low_stock_threshold = excluded.low_stock_threshold,
           cost_price = excluded.cost_price,
           selling_price = excluded.selling_price,
           created_at = excluded.created_at,
           updated_at = excluded.updated_at,
           photo_data = CASE
             WHEN products.image_path IS NOT excluded.image_path
               OR products.updated_at IS NOT excluded.updated_at THEN NULL
             ELSE products.photo_data
           END,
           image_path = excluded.image_path,
           photo_url = excluded.photo_url`,
        product.id,
        product.name,
        product.category,
        product.type,
        product.shop_stock,
        product.warehouse_stock,
        product.min_stock_level,
        product.buying_price,
        product.price,
        product.created_at,
        product.updated_at,
        product.image_path,
        product.photo_url,
      );
    }
  });
}

export async function getBusinessRecordForSync(
  entityType: SyncEntityType,
  entityId: string,
  businessId?: string,
): Promise<Record<string, unknown> | null> {
  const database = await getDatabase(businessId);
  if (entityType === 'sale') {
    const sale = await database.getFirstAsync<{
      id: string;
      customer_name: string;
      payment_method: SalePaymentMethod;
      total: number;
      amount_paid: number;
      created_at: string;
      due_date: string | null;
      note: string;
    }>('SELECT * FROM sales WHERE id = ?', entityId);
    if (!sale) return null;
    const items = await database.getAllAsync<{
      id: string;
      product_id: string;
      product_name: string;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id', entityId);
    return {
      id: sale.id,
      customerName: sale.customer_name,
      paymentMethod: sale.payment_method,
      total: Number(sale.total),
      amountPaid: Number(sale.amount_paid),
      createdAt: sale.created_at,
      dueDate: sale.due_date,
      note: sale.note,
      items: items.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
      })),
    };
  }

  if (entityType === 'debtor') {
    const row = await database.getFirstAsync<{
      id: string;
      customer_name: string;
      contact: string;
      total_amount: number;
      amount_paid: number;
      created_at: string;
      due_date: string | null;
      note: string;
      source_sale_id: string | null;
    }>('SELECT * FROM debtor_accounts WHERE id = ?', entityId);
    return row
      ? {
          id: row.id,
          name: row.customer_name,
          contact: row.contact,
          totalAmount: Number(row.total_amount),
          amountPaid: Number(row.amount_paid),
          createdAt: row.created_at,
          dueDate: row.due_date,
          note: row.note,
          sourceId: row.source_sale_id,
        }
      : null;
  }

  if (entityType === 'creditor') {
    const row = await database.getFirstAsync<{
      id: string;
      supplier_name: string;
      contact: string;
      description: string;
      total_amount: number;
      amount_paid: number;
      created_at: string;
      due_date: string | null;
      note: string;
      source_purchase_id: string | null;
    }>('SELECT * FROM creditor_accounts WHERE id = ?', entityId);
    return row
      ? {
          id: row.id,
          name: row.supplier_name,
          contact: row.contact,
          description: row.description,
          totalAmount: Number(row.total_amount),
          amountPaid: Number(row.amount_paid),
          createdAt: row.created_at,
          dueDate: row.due_date,
          note: row.note,
          sourceId: row.source_purchase_id,
        }
      : null;
  }

  if (entityType === 'debtor_payment' || entityType === 'creditor_payment') {
    const table = entityType === 'debtor_payment' ? 'debtor_payments' : 'creditor_payments';
    const accountColumn = entityType === 'debtor_payment' ? 'debtor_id' : 'creditor_id';
    const row = await database.getFirstAsync<{
      id: string;
      account_id: string;
      amount: number;
      payment_method: PaymentMethod;
      paid_at: string;
      note: string;
    }>(
      `SELECT id, ${accountColumn} AS account_id, amount, payment_method, paid_at, note
       FROM ${table} WHERE id = ?`,
      entityId,
    );
    return row
      ? {
          id: row.id,
          accountId: row.account_id,
          amount: Number(row.amount),
          paymentMethod: row.payment_method,
          paidAt: row.paid_at,
          note: row.note,
        }
      : null;
  }

  const purchase = await database.getFirstAsync<{
    id: string;
    product_id: string;
    product_name: string;
    supplier_name: string;
    quantity: number;
    unit_cost: number;
    total_amount: number;
    amount_paid: number;
    payment_mode: SalePaymentMethod;
    destination: 'shop' | 'warehouse';
    created_at: string;
    due_date: string | null;
    note: string;
  }>('SELECT * FROM purchases WHERE id = ?', entityId);
  return purchase
    ? {
        id: purchase.id,
        productId: purchase.product_id,
        productName: purchase.product_name,
        supplierName: purchase.supplier_name,
        quantity: Number(purchase.quantity),
        unitCost: Number(purchase.unit_cost),
        totalAmount: Number(purchase.total_amount),
        amountPaid: Number(purchase.amount_paid),
        paymentMode: purchase.payment_mode,
        destination: purchase.destination,
        createdAt: purchase.created_at,
        dueDate: purchase.due_date,
        note: purchase.note,
      }
    : null;
}

export async function applyCloudBusinessRecords(
  records: CloudBusinessRecord[],
  businessId?: string,
): Promise<void> {
  const database = await getDatabase(businessId);
  const priority: Record<SyncEntityType, number> = {
    sale: 0,
    debtor: 1,
    debtor_payment: 2,
    creditor: 3,
    creditor_payment: 4,
    purchase: 5,
  };
  const ordered = [...records].sort(
    (left, right) => priority[left.entity_type] - priority[right.entity_type],
  );

  await withDatabaseTransaction(database, async (transaction) => {
    for (const record of ordered) {
      const localChange = await transaction.getFirstAsync<{ id: string }>(
        `SELECT id FROM sync_outbox WHERE entity_type = ? AND entity_id = ? LIMIT 1`,
        record.entity_type,
        record.entity_id,
      );
      if (localChange) continue;

      if (record.is_deleted) {
        const tableByType: Record<SyncEntityType, string> = {
          sale: 'sales',
          debtor: 'debtor_accounts',
          debtor_payment: 'debtor_payments',
          creditor: 'creditor_accounts',
          creditor_payment: 'creditor_payments',
          purchase: 'purchases',
        };
        await transaction.runAsync(
          `DELETE FROM ${tableByType[record.entity_type]} WHERE id = ?`,
          record.entity_id,
        );
        continue;
      }

      const payload = record.payload;
      if (record.entity_type === 'sale') {
        const paymentMethod: SalePaymentMethod =
          payload.paymentMethod === 'mobile_money' || payload.paymentMethod === 'credit'
            ? payload.paymentMethod
            : 'cash';
        const createdAt = typeof payload.createdAt === 'string' ? payload.createdAt : record.updated_at;
        const customerName =
          typeof payload.customerName === 'string' ? payload.customerName : 'Walk-in customer';
        await transaction.runAsync(
          `INSERT INTO sales
           (id, customer_name, payment_method, total, amount_paid, created_at, due_date, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             customer_name = excluded.customer_name,
             payment_method = excluded.payment_method,
             total = excluded.total,
             amount_paid = excluded.amount_paid,
             created_at = excluded.created_at,
             due_date = excluded.due_date,
             note = excluded.note`,
          record.entity_id,
          customerName,
          paymentMethod,
          Number(payload.total ?? 0),
          Number(payload.amountPaid ?? 0),
          createdAt,
          typeof payload.dueDate === 'string' ? payload.dueDate : null,
          typeof payload.note === 'string' ? payload.note : '',
        );

        await transaction.runAsync('DELETE FROM sale_items WHERE sale_id = ?', record.entity_id);
        const items = Array.isArray(payload.items) ? payload.items : [];
        for (const value of items) {
          if (!value || typeof value !== 'object') continue;
          const item = value as Record<string, unknown>;
          const productId = String(item.productId ?? '');
          if (!productId) continue;
          await transaction.runAsync(
            `INSERT INTO sale_items
             (id, sale_id, product_id, product_name, quantity, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               product_name = excluded.product_name,
               quantity = excluded.quantity,
               unit_price = excluded.unit_price,
               line_total = excluded.line_total`,
            String(item.id ?? `${record.entity_id}-${productId}`),
            record.entity_id,
            productId,
            String(item.productName ?? item.name ?? 'Product'),
            Number(item.quantity ?? 0),
            Number(item.unitPrice ?? item.price ?? 0),
            Number(item.lineTotal ?? Number(item.unitPrice ?? item.price ?? 0) * Number(item.quantity ?? 0)),
          );
        }

        if (paymentMethod === 'credit') {
          await transaction.runAsync(
            `INSERT INTO debtor_accounts
             (id, customer_name, total_amount, amount_paid, created_at, due_date, note, source_sale_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               customer_name = excluded.customer_name,
               total_amount = excluded.total_amount,
               amount_paid = excluded.amount_paid,
               due_date = excluded.due_date,
               note = excluded.note`,
            record.entity_id,
            customerName,
            Number(payload.total ?? 0),
            Number(payload.amountPaid ?? 0),
            createdAt,
            typeof payload.dueDate === 'string' ? payload.dueDate : null,
            typeof payload.note === 'string' ? payload.note : '',
            record.entity_id,
          );
        }
      } else if (record.entity_type === 'debtor') {
        await transaction.runAsync(
          `INSERT INTO debtor_accounts
           (id, customer_name, contact, total_amount, amount_paid, created_at, due_date, note, source_sale_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             customer_name = excluded.customer_name,
             contact = excluded.contact,
             total_amount = excluded.total_amount,
             amount_paid = excluded.amount_paid,
             due_date = excluded.due_date,
             note = excluded.note,
             source_sale_id = excluded.source_sale_id`,
          record.entity_id,
          String(payload.name ?? payload.customerName ?? ''),
          String(payload.contact ?? ''),
          Number(payload.totalAmount ?? 0),
          Number(payload.amountPaid ?? 0),
          String(payload.createdAt ?? record.updated_at),
          typeof payload.dueDate === 'string' ? payload.dueDate : null,
          String(payload.note ?? ''),
          typeof payload.sourceId === 'string' ? payload.sourceId : null,
        );
      } else if (record.entity_type === 'creditor') {
        await transaction.runAsync(
          `INSERT INTO creditor_accounts
           (id, supplier_name, contact, description, total_amount, amount_paid, created_at, due_date, note, source_purchase_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             supplier_name = excluded.supplier_name,
             contact = excluded.contact,
             description = excluded.description,
             total_amount = excluded.total_amount,
             amount_paid = excluded.amount_paid,
             due_date = excluded.due_date,
             note = excluded.note,
             source_purchase_id = excluded.source_purchase_id`,
          record.entity_id,
          String(payload.name ?? payload.supplierName ?? ''),
          String(payload.contact ?? payload.supplierContact ?? ''),
          String(payload.description ?? payload.productName ?? ''),
          Number(payload.totalAmount ?? 0),
          Number(payload.amountPaid ?? 0),
          String(payload.createdAt ?? record.updated_at),
          typeof payload.dueDate === 'string' ? payload.dueDate : null,
          String(payload.note ?? ''),
          typeof payload.sourceId === 'string' ? payload.sourceId : null,
        );
      } else if (record.entity_type === 'debtor_payment' || record.entity_type === 'creditor_payment') {
        const debtor = record.entity_type === 'debtor_payment';
        const table = debtor ? 'debtor_payments' : 'creditor_payments';
        const accountColumn = debtor ? 'debtor_id' : 'creditor_id';
        await transaction.runAsync(
          `INSERT INTO ${table} (id, ${accountColumn}, amount, payment_method, paid_at, note)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             amount = excluded.amount,
             payment_method = excluded.payment_method,
             paid_at = excluded.paid_at,
             note = excluded.note`,
          record.entity_id,
          String(payload.accountId ?? ''),
          Number(payload.amount ?? 0),
          payload.paymentMethod === 'mobile_money' || payload.paymentMethod === 'bank_transfer'
            ? payload.paymentMethod
            : 'cash',
          String(payload.paidAt ?? record.updated_at),
          String(payload.note ?? ''),
        );
      } else {
        await transaction.runAsync(
          `INSERT INTO purchases
           (id, product_id, product_name, supplier_name, quantity, unit_cost, total_amount,
            amount_paid, payment_mode, destination, created_at, due_date, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             product_name = excluded.product_name,
             supplier_name = excluded.supplier_name,
             quantity = excluded.quantity,
             unit_cost = excluded.unit_cost,
             total_amount = excluded.total_amount,
             amount_paid = excluded.amount_paid,
             payment_mode = excluded.payment_mode,
             destination = excluded.destination,
             due_date = excluded.due_date,
             note = excluded.note`,
          record.entity_id,
          String(payload.productId ?? ''),
          String(payload.productName ?? ''),
          String(payload.supplierName ?? ''),
          Number(payload.quantity ?? 0),
          Number(payload.unitCost ?? 0),
          Number(payload.totalAmount ?? 0),
          Number(payload.amountPaid ?? 0),
          payload.paymentMode === 'mobile_money' || payload.paymentMode === 'credit'
            ? payload.paymentMode
            : 'cash',
          payload.destination === 'warehouse' ? 'warehouse' : 'shop',
          String(payload.createdAt ?? record.updated_at),
          typeof payload.dueDate === 'string' ? payload.dueDate : null,
          String(payload.note ?? ''),
        );
      }
    }
  });
}

export async function updateProductPhotoDetails(
  productId: string,
  imagePath: string | null,
  photoUrl: string | null,
  businessId?: string,
): Promise<void> {
  const database = await getDatabase(businessId);
  await database.runAsync(
    'UPDATE products SET image_path = ?, photo_url = ? WHERE id = ?',
    imagePath,
    photoUrl,
    productId,
  );
}

export async function addProduct(input: ProductInput): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('Enter a product name.');
  assertNonNegativeInteger(input.shopStock, 'Shop stock');
  assertNonNegativeInteger(input.warehouseStock, 'Warehouse stock');
  assertNonNegativeInteger(input.lowStockThreshold, 'Low-stock threshold');
  assertNonNegativeInteger(input.costPrice, 'Cost price');
  assertNonNegativeInteger(input.sellingPrice, 'Selling price');

  const database = await getDatabase();
  const id = createId();
  const timestamp = nowIso();
  const product = {
    id,
    name,
    category: input.category.trim() || 'General',
    variant: input.variant.trim(),
    photoData: input.photoData ?? null,
    shopStock: input.shopStock,
    warehouseStock: input.warehouseStock,
    lowStockThreshold: input.lowStockThreshold,
    costPrice: input.costPrice,
    sellingPrice: input.sellingPrice,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await withDatabaseTransaction(database, async (transaction) => {
    await transaction.runAsync(
      `INSERT INTO products
       (id, name, category, variant, shop_stock, warehouse_stock, low_stock_threshold,
        cost_price, selling_price, created_at, updated_at, photo_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      product.name,
      product.category,
      product.variant,
      product.shopStock,
      product.warehouseStock,
      product.lowStockThreshold,
      product.costPrice,
      product.sellingPrice,
      timestamp,
      timestamp,
      product.photoData,
    );
    await enqueueChange(transaction, 'product', id, {
      id,
      name: product.name,
      category: product.category,
      variant: product.variant,
      shopStock: product.shopStock,
      warehouseStock: product.warehouseStock,
      lowStockThreshold: product.lowStockThreshold,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    });
  });

  return id;
}

export async function recordSale(input: {
  customerName: string;
  paymentMethod: SalePaymentMethod;
  dueDate: string | null;
  note: string;
  items: SaleItemInput[];
}): Promise<{ id: string; total: number }> {
  if (input.items.length === 0) throw new Error('Add at least one product to the cart.');
  if (!input.customerName.trim()) throw new Error('Enter the customer name.');

  const quantities = new Map<string, { quantity: number; unitPrice?: number }>();
  for (const item of input.items) {
    assertPositiveInteger(item.quantity, 'Item quantity');
    const existing = quantities.get(item.productId);
    if (existing && existing.unitPrice !== item.unitPrice) {
      throw new Error('A product cannot have multiple prices in one sale.');
    }
    quantities.set(item.productId, {
      quantity: (existing?.quantity ?? 0) + item.quantity,
      unitPrice: item.unitPrice,
    });
  }
  for (const item of quantities.values()) {
    assertPositiveInteger(item.quantity, 'Item quantity');
  }

  const database = await getDatabase();
  const saleId = createId();
  const debtorId = input.paymentMethod === 'credit' ? saleId : null;
  const timestamp = nowIso();
  let total = 0;
  const saleItems: {
    id: string;
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[] = [];

  await withDatabaseTransaction(database, async (transaction) => {
    for (const [productId, itemInput] of quantities) {
      const { quantity } = itemInput;
      const product = await transaction.getFirstAsync<{
        id: string;
        name: string;
        selling_price: number;
        shop_stock: number;
      }>('SELECT id, name, selling_price, shop_stock FROM products WHERE id = ?', productId);
      if (!product) throw new Error('A product in your cart no longer exists.');
      if (Number(product.shop_stock) < quantity) {
        throw new Error(`Not enough shop stock for ${product.name}.`);
      }

      const unitPrice = itemInput.unitPrice ?? Number(product.selling_price);
      assertNonNegativeInteger(unitPrice, 'Unit price');
      const lineTotal = unitPrice * quantity;
      assertNonNegativeInteger(lineTotal, 'Sale item total');
      total += lineTotal;
      assertNonNegativeInteger(total, 'Sale total');
      saleItems.push({
        id: createId(),
        productId,
        productName: product.name,
        quantity,
        unitPrice,
        lineTotal,
      });

      const updateResult = await transaction.runAsync(
        `UPDATE products
         SET shop_stock = shop_stock - ?, updated_at = ?
         WHERE id = ? AND shop_stock >= ?`,
        quantity,
        timestamp,
        productId,
        quantity,
      );
      if (updateResult.changes !== 1) {
        throw new Error(`Not enough shop stock for ${product.name}.`);
      }
    }

    if (input.paymentMethod === 'credit' && total === 0) {
      throw new Error('Credit sales must have a total greater than zero.');
    }

    await transaction.runAsync(
      `INSERT INTO sales (id, customer_name, payment_method, total, amount_paid, created_at, due_date, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      saleId,
      input.customerName.trim(),
      input.paymentMethod,
      total,
      input.paymentMethod === 'credit' ? 0 : total,
      timestamp,
      input.paymentMethod === 'credit' ? input.dueDate : null,
      input.note.trim(),
    );

    for (const item of saleItems) {
      await transaction.runAsync(
        `INSERT INTO sale_items
         (id, sale_id, product_id, product_name, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        item.id,
        saleId,
        item.productId,
        item.productName,
        item.quantity,
        item.unitPrice,
        item.lineTotal,
      );
      await enqueueChange(transaction, 'sale_item', item.id, { ...item, saleId });
    }

    const sale = {
      id: saleId,
      customerName: input.customerName.trim(),
      paymentMethod: input.paymentMethod,
      total,
      amountPaid: input.paymentMethod === 'credit' ? 0 : total,
      createdAt: timestamp,
      dueDate: input.paymentMethod === 'credit' ? input.dueDate : null,
      note: input.note.trim(),
      items: saleItems,
    };
    await enqueueChange(transaction, 'sale', saleId, sale);

    if (debtorId) {
      const debtor = {
        id: debtorId,
        customerName: input.customerName.trim(),
        contact: '',
        totalAmount: total,
        amountPaid: 0,
        createdAt: timestamp,
        dueDate: input.dueDate,
        note: input.note.trim(),
        sourceSaleId: saleId,
      };
      await transaction.runAsync(
        `INSERT INTO debtor_accounts
         (id, customer_name, total_amount, amount_paid, created_at, due_date, note, source_sale_id)
         VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
        debtorId,
        debtor.customerName,
        total,
        timestamp,
        input.dueDate,
        debtor.note,
        saleId,
      );
      await enqueueChange(transaction, 'debtor', debtorId, debtor);
    }

    for (const item of saleItems) {
      await enqueueChange(transaction, 'product', item.productId, {
        id: item.productId,
        shopStockDelta: -item.quantity,
        updatedAt: timestamp,
      });
    }
  });

  return { id: saleId, total };
}

export async function getReturnableSales(search = ''): Promise<ReturnableSale[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const rows = await database.getAllAsync<{
    id: string;
    customer_name: string;
    payment_method: SalePaymentMethod;
    total: number;
    created_at: string;
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    returned_quantity: number;
  }>(
    `SELECT s.id, s.customer_name, s.payment_method, s.total, s.created_at,
            i.product_id, i.product_name, i.quantity, i.unit_price,
            COALESCE(SUM(r.quantity), 0) AS returned_quantity
     FROM sales s
     JOIN sale_items i ON i.sale_id = s.id
     LEFT JOIN sale_returns r ON r.sale_id = s.id AND r.product_id = i.product_id
     WHERE s.total > 0
       AND (? = '' OR lower(s.id) LIKE '%' || ? || '%'
         OR lower(s.customer_name) LIKE '%' || ? || '%'
         OR lower(i.product_name) LIKE '%' || ? || '%')
     GROUP BY i.id
     HAVING returned_quantity < i.quantity
     ORDER BY s.created_at DESC`,
    query,
    query,
    query,
    query,
  );
  const sales = new Map<string, ReturnableSale>();
  for (const row of rows) {
    let sale = sales.get(row.id);
    if (!sale) {
      sale = {
        id: row.id,
        customerName: row.customer_name,
        paymentMethod: row.payment_method,
        total: Number(row.total),
        createdAt: row.created_at,
        items: [],
      };
      sales.set(row.id, sale);
    }
    sale.items.push({
      productId: row.product_id,
      productName: row.product_name,
      quantity: Number(row.quantity),
      returnedQuantity: Number(row.returned_quantity),
      unitPrice: Number(row.unit_price),
    });
  }
  return [...sales.values()];
}

export async function processSaleReturn(input: {
  saleId: string;
  productId: string;
  quantity: number;
  reason: string;
  stockStatus: 'reinstated' | 'discarded';
}): Promise<void> {
  assertPositiveInteger(input.quantity, 'Return quantity');
  const database = await getDatabase();
  const timestamp = nowIso();
  const returnId = createId();

  await withDatabaseTransaction(database, async (transaction) => {
    const sale = await transaction.getFirstAsync<{
      payment_method: SalePaymentMethod;
      total: number;
      amount_paid: number;
    }>(
      'SELECT payment_method, total, amount_paid FROM sales WHERE id = ?',
      input.saleId,
    );
    if (!sale) throw new Error('The sale could not be found.');

    const item = await transaction.getFirstAsync<{
      product_name: string;
      quantity: number;
      unit_price: number;
    }>(
      'SELECT product_name, quantity, unit_price FROM sale_items WHERE sale_id = ? AND product_id = ?',
      input.saleId,
      input.productId,
    );
    if (!item) throw new Error('The selected item is not part of this sale.');

    const alreadyReturned = await transaction.getFirstAsync<{ quantity: number }>(
      'SELECT COALESCE(SUM(quantity), 0) AS quantity FROM sale_returns WHERE sale_id = ? AND product_id = ?',
      input.saleId,
      input.productId,
    );
    const remaining = Number(item.quantity) - Number(alreadyReturned?.quantity ?? 0);
    if (input.quantity > remaining) {
      throw new Error(`Only ${remaining} item(s) remain available for return.`);
    }

    const refund = Number(item.unit_price) * input.quantity;
    const newTotal = Math.max(0, Number(sale.total) - refund);
    const newPaid = Math.min(newTotal, Number(sale.amount_paid));
    await transaction.runAsync(
      `INSERT INTO sale_returns
       (id, sale_id, product_id, product_name, quantity, amount, reason, stock_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      returnId,
      input.saleId,
      input.productId,
      item.product_name,
      input.quantity,
      refund,
      input.reason.trim(),
      input.stockStatus,
      timestamp,
    );
    await transaction.runAsync(
      'UPDATE sales SET total = ?, amount_paid = ? WHERE id = ?',
      newTotal,
      newPaid,
      input.saleId,
    );
    if (sale.payment_method === 'credit') {
      await transaction.runAsync(
        `UPDATE debtor_accounts
         SET total_amount = ?, amount_paid = ?
         WHERE source_sale_id = ?`,
        newTotal,
        newPaid,
        input.saleId,
      );
    }

    if (input.stockStatus === 'reinstated') {
      const stockResult = await transaction.runAsync(
        'UPDATE products SET shop_stock = shop_stock + ?, updated_at = ? WHERE id = ?',
        input.quantity,
        timestamp,
        input.productId,
      );
      if (stockResult.changes !== 1) {
        throw new Error('The original product is no longer available in inventory.');
      }
    }
  });
}

export async function getManagementEntries(search = ''): Promise<LedgerEntry[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const rows = await database.getAllAsync<{
    id: string;
    kind: LedgerEntry['kind'];
    title: string;
    category: string;
    amount: number;
    created_at: string;
    note: string;
  }>(
    `SELECT id, kind, title, category, amount, created_at, note
     FROM management_entries
     WHERE ? = '' OR lower(title) LIKE '%' || ? || '%'
       OR lower(category) LIKE '%' || ? || '%' OR lower(note) LIKE '%' || ? || '%'
     ORDER BY created_at DESC`,
    query,
    query,
    query,
    query,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    amount: Number(row.amount),
    createdAt: row.created_at,
    note: row.note,
  }));
}

export async function getManagementActivities(search = ''): Promise<ManagementActivity[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const [entries, sales, payments] = await Promise.all([
    getManagementEntries(search),
    database.getAllAsync<{
      id: string;
      customer_name: string;
      total: number;
      created_at: string;
    }>(
      `SELECT id, customer_name, total, created_at FROM sales
       WHERE payment_method != 'credit' AND total > 0
         AND (? = '' OR lower(customer_name) LIKE '%' || ? || '%'
           OR lower(id) LIKE '%' || ? || '%')
       ORDER BY created_at DESC`,
      query,
      query,
      query,
    ),
    database.getAllAsync<{
      id: string;
      amount: number;
      paid_at: string;
      note: string;
      customer_name: string;
    }>(
      `SELECT p.id, p.amount, p.paid_at, p.note, a.customer_name
       FROM debtor_payments p
       JOIN debtor_accounts a ON a.id = p.debtor_id
       WHERE ? = '' OR lower(a.customer_name) LIKE '%' || ? || '%'
         OR lower(p.note) LIKE '%' || ? || '%'
       ORDER BY p.paid_at DESC`,
      query,
      query,
      query,
    ),
  ]);
  return [
    ...entries.map((entry) => ({ ...entry, source: 'manual' as const })),
    ...sales.map((sale) => ({
      id: sale.id,
      kind: 'inflow' as const,
      title: `Sale · ${sale.customer_name}`,
      category: 'Sales',
      amount: Number(sale.total),
      createdAt: sale.created_at,
      note: 'Automatically recorded from checkout',
      source: 'sale' as const,
    })),
    ...payments.map((payment) => ({
      id: payment.id,
      kind: 'inflow' as const,
      title: `Customer payment · ${payment.customer_name}`,
      category: 'Debtor payment',
      amount: Number(payment.amount),
      createdAt: payment.paid_at,
      note: payment.note,
      source: 'payment' as const,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveManagementEntry(input: Omit<LedgerEntry, 'id' | 'createdAt'> & { id?: string }): Promise<void> {
  const title = input.title.trim();
  if (!title) throw new Error('Enter a description for this entry.');
  assertPositiveInteger(input.amount, 'Amount');
  const database = await getDatabase();
  const id = input.id ?? createId();
  const timestamp = nowIso();
  if (input.id) {
    await database.runAsync(
      `UPDATE management_entries
       SET kind = ?, title = ?, category = ?, amount = ?, note = ?
       WHERE id = ?`,
      input.kind,
      title,
      input.category.trim(),
      input.amount,
      input.note.trim(),
      input.id,
    );
  } else {
    await database.runAsync(
      `INSERT INTO management_entries (id, kind, title, category, amount, created_at, note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.kind,
      title,
      input.category.trim(),
      input.amount,
      timestamp,
      input.note.trim(),
    );
  }
}

export async function deleteManagementEntry(id: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM management_entries WHERE id = ?', id);
}

export async function getProductLoans(search = ''): Promise<ProductLoan[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const rows = await database.getAllAsync<{
    id: string;
    direction: ProductLoan['direction'];
    counterparty: string;
    location: string;
    product_id: string;
    product_name: string;
    quantity: number;
    returned_quantity: number;
    due_date: string | null;
    created_at: string;
  }>(
    `SELECT id, direction, counterparty, location, product_id, product_name,
            quantity, returned_quantity, due_date, created_at
     FROM product_loans
     WHERE ? = '' OR lower(counterparty) LIKE '%' || ? || '%'
       OR lower(product_name) LIKE '%' || ? || '%'
     ORDER BY created_at DESC`,
    query,
    query,
    query,
  );
  return rows.map((row) => ({
    id: row.id,
    direction: row.direction,
    counterparty: row.counterparty,
    location: row.location,
    productId: row.product_id,
    productName: row.product_name,
    quantity: Number(row.quantity),
    returnedQuantity: Number(row.returned_quantity),
    dueDate: row.due_date,
    createdAt: row.created_at,
  }));
}

export async function recordProductLoan(input: {
  direction: ProductLoan['direction'];
  counterparty: string;
  location: string;
  productId: string;
  quantity: number;
  dueDate: string | null;
}): Promise<void> {
  const counterparty = input.counterparty.trim();
  if (!counterparty) throw new Error('Enter the borrower or supplier name.');
  assertPositiveInteger(input.quantity, 'Quantity');
  const database = await getDatabase();
  const id = createId();
  const timestamp = nowIso();

  await withDatabaseTransaction(database, async (transaction) => {
    const product = await transaction.getFirstAsync<{ name: string; shop_stock: number }>(
      'SELECT name, shop_stock FROM products WHERE id = ?',
      input.productId,
    );
    if (!product) throw new Error('Select a product from your inventory.');
    if (input.direction === 'lent' && Number(product.shop_stock) < input.quantity) {
      throw new Error(`Only ${Number(product.shop_stock)} item(s) are in shop stock.`);
    }
    await transaction.runAsync(
      `INSERT INTO product_loans
       (id, direction, counterparty, location, product_id, product_name, quantity, due_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.direction,
      counterparty,
      input.location.trim(),
      input.productId,
      product.name,
      input.quantity,
      input.dueDate || null,
      timestamp,
    );
    await transaction.runAsync(
      `INSERT INTO product_loan_events (id, loan_id, direction, action, quantity, occurred_at)
       VALUES (?, ?, ?, 'created', ?, ?)`,
      createId(),
      id,
      input.direction,
      input.quantity,
      timestamp,
    );
    const stockDelta = input.direction === 'lent' ? -input.quantity : input.quantity;
    await transaction.runAsync(
      'UPDATE products SET shop_stock = shop_stock + ?, updated_at = ? WHERE id = ?',
      stockDelta,
      timestamp,
      input.productId,
    );
  });
}

export async function returnProductLoan(id: string, quantity: number): Promise<void> {
  assertPositiveInteger(quantity, 'Return quantity');
  const database = await getDatabase();
  const timestamp = nowIso();
  await withDatabaseTransaction(database, async (transaction) => {
    const loan = await transaction.getFirstAsync<{
      direction: ProductLoan['direction'];
      product_id: string;
      quantity: number;
      returned_quantity: number;
    }>(
      'SELECT direction, product_id, quantity, returned_quantity FROM product_loans WHERE id = ?',
      id,
    );
    if (!loan) throw new Error('This loan record could not be found.');
    const outstanding = Number(loan.quantity) - Number(loan.returned_quantity);
    if (quantity > outstanding) {
      throw new Error(`Only ${outstanding} item(s) are still outstanding.`);
    }
    if (loan.direction === 'borrowed') {
      const product = await transaction.getFirstAsync<{ shop_stock: number }>(
        'SELECT shop_stock FROM products WHERE id = ?',
        loan.product_id,
      );
      if (!product || Number(product.shop_stock) < quantity) {
        throw new Error('There is not enough stock to return these borrowed items.');
      }
    }
    const stockDelta = loan.direction === 'lent' ? quantity : -quantity;
    await transaction.runAsync(
      'UPDATE products SET shop_stock = shop_stock + ?, updated_at = ? WHERE id = ?',
      stockDelta,
      timestamp,
      loan.product_id,
    );
    await transaction.runAsync(
      'UPDATE product_loans SET returned_quantity = returned_quantity + ? WHERE id = ?',
      quantity,
      id,
    );
    await transaction.runAsync(
      `INSERT INTO product_loan_events (id, loan_id, direction, action, quantity, occurred_at)
       VALUES (?, ?, ?, 'returned', ?, ?)`,
      createId(),
      id,
      loan.direction,
      quantity,
      timestamp,
    );
  });
}

export async function getManagementSummary(): Promise<ManagementSummary> {
  const database = await getDatabase();
  const start = new Date();
  const weekday = start.getDay() || 7;
  start.setDate(start.getDate() - weekday + 1);
  start.setHours(0, 0, 0, 0);
  const startIso = start.toISOString();

  const sales = await database.getFirstAsync<{ amount: number }>(
    `SELECT COALESCE(SUM(total), 0) AS amount FROM sales
     WHERE payment_method != 'credit' AND created_at >= ?`,
    startIso,
  );
  const payments = await database.getFirstAsync<{ amount: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS amount FROM debtor_payments WHERE paid_at >= ?',
    startIso,
  );
  const incomes = await database.getFirstAsync<{ amount: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS amount FROM management_entries
     WHERE kind = 'inflow' AND created_at >= ?`,
    startIso,
  );
  const expenses = await database.getFirstAsync<{ amount: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS amount FROM management_entries
     WHERE kind = 'expense' AND created_at >= ?`,
    startIso,
  );
  const weeklyLoanEvents = await database.getAllAsync<{
    day: string;
    direction: ProductLoan['direction'];
    action: 'created' | 'returned';
    quantity: number;
  }>(
    `SELECT date(occurred_at, 'localtime') AS day, direction, action,
            SUM(quantity) AS quantity
     FROM product_loan_events WHERE occurred_at >= ?
     GROUP BY day, direction, action`,
    startIso,
  );
  const weeklySales = await database.getAllAsync<{ day: string; amount: number }>(
    `SELECT date(created_at, 'localtime') AS day, SUM(total) AS amount
     FROM sales WHERE payment_method != 'credit' AND created_at >= ?
     GROUP BY day`,
    startIso,
  );
  const weeklyPayments = await database.getAllAsync<{ day: string; amount: number }>(
    `SELECT date(paid_at, 'localtime') AS day, SUM(amount) AS amount
     FROM debtor_payments WHERE paid_at >= ? GROUP BY day`,
    startIso,
  );
  const weeklyIncomes = await database.getAllAsync<{ day: string; amount: number }>(
    `SELECT date(created_at, 'localtime') AS day, SUM(amount) AS amount
     FROM management_entries WHERE kind = 'inflow' AND created_at >= ? GROUP BY day`,
    startIso,
  );
  const weeklyExpenses = await database.getAllAsync<{ day: string; amount: number }>(
    `SELECT date(created_at, 'localtime') AS day, SUM(amount) AS amount
     FROM management_entries WHERE kind = 'expense' AND created_at >= ? GROUP BY day`,
    startIso,
  );
  const inflowByDay = new Map<string, number>();
  for (const row of [...weeklySales, ...weeklyPayments, ...weeklyIncomes]) {
    inflowByDay.set(row.day, (inflowByDay.get(row.day) ?? 0) + Number(row.amount));
  }
  const expenseByDay = new Map(weeklyExpenses.map((row) => [row.day, Number(row.amount)]));
  const loanByDay = new Map<string, { lent: number; borrowed: number }>();
  let lent = 0;
  let retrieved = 0;
  let borrowed = 0;
  let returnedToSupplier = 0;
  for (const event of weeklyLoanEvents) {
    const quantity = Number(event.quantity);
    const item = loanByDay.get(event.day) ?? { lent: 0, borrowed: 0 };
    if (event.direction === 'lent') {
      if (event.action === 'created') {
        lent += quantity;
        item.lent += quantity;
      } else {
        retrieved += quantity;
      }
    } else if (event.action === 'created') {
      borrowed += quantity;
      item.borrowed += quantity;
    } else {
      returnedToSupplier += quantity;
    }
    loanByDay.set(event.day, item);
  }

  const trend = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const day = localDateKey(date);
    return {
      day: date.toLocaleDateString('en', { weekday: 'short' }).slice(0, 1),
      inflows: (inflowByDay.get(day) ?? 0),
      expenses: expenseByDay.get(day) ?? 0,
      lent: loanByDay.get(day)?.lent ?? 0,
      borrowed: loanByDay.get(day)?.borrowed ?? 0,
    };
  });

  return {
    inflows: Number(sales?.amount ?? 0) + Number(payments?.amount ?? 0) + Number(incomes?.amount ?? 0),
    expenses: Number(expenses?.amount ?? 0),
    lent,
    retrieved,
    borrowed,
    returnedToSupplier,
    trend,
  };
}

export async function getAccounts(kind: AccountKind, search = ''): Promise<AccountRecord[]> {
  const database = await getDatabase();
  const query = search.trim().toLowerCase();
  const rows =
    kind === 'debtor'
      ? await database.getAllAsync<AccountRow>(
          `SELECT id, customer_name AS name, contact, '' AS description,
                  total_amount, amount_paid, created_at, due_date, note,
                  source_sale_id AS source_id
           FROM debtor_accounts
           WHERE ? = '' OR lower(customer_name) LIKE '%' || ? || '%' OR lower(contact) LIKE '%' || ? || '%'
           ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, created_at DESC`,
          query,
          query,
          query,
        )
      : await database.getAllAsync<AccountRow>(
          `SELECT id, supplier_name AS name, contact, description,
                  total_amount, amount_paid, created_at, due_date, note,
                  source_purchase_id AS source_id
           FROM creditor_accounts
           WHERE ? = '' OR lower(supplier_name) LIKE '%' || ? || '%' OR lower(contact) LIKE '%' || ? || '%'
           ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, created_at DESC`,
          query,
          query,
          query,
        );

  return rows.map(mapAccount);
}

export async function addManualAccount(
  kind: AccountKind,
  input: { name: string; contact: string; amount: number; dueDate: string | null; note: string },
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error(`Enter the ${kind === 'debtor' ? 'customer' : 'supplier'} name.`);
  assertPositiveInteger(input.amount, 'Amount owed');

  const database = await getDatabase();
  const id = createId();
  const timestamp = nowIso();
  const payload = {
    id,
    name,
    contact: input.contact.trim(),
    totalAmount: input.amount,
    amountPaid: 0,
    createdAt: timestamp,
    dueDate: input.dueDate,
    note: input.note.trim(),
    sourceId: null,
  };

  await withDatabaseTransaction(database, async (transaction) => {
    if (kind === 'debtor') {
      await transaction.runAsync(
        `INSERT INTO debtor_accounts
         (id, customer_name, contact, total_amount, amount_paid, created_at, due_date, note)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
        id,
        name,
        input.contact.trim(),
        input.amount,
        timestamp,
        input.dueDate,
        input.note.trim(),
      );
    } else {
      await transaction.runAsync(
        `INSERT INTO creditor_accounts
         (id, supplier_name, contact, description, total_amount, amount_paid, created_at, due_date, note)
         VALUES (?, ?, ?, '', ?, 0, ?, ?, ?)`,
        id,
        name,
        input.contact.trim(),
        input.amount,
        timestamp,
        input.dueDate,
        input.note.trim(),
      );
    }
    await enqueueChange(transaction, kind, id, payload);
  });
}

export async function recordAccountPayment(
  kind: AccountKind,
  id: string,
  amount: number,
  paymentMethod: PaymentMethod,
  note: string,
): Promise<number> {
  assertPositiveInteger(amount, 'Payment');
  const database = await getDatabase();
  const paymentId = createId();
  const timestamp = nowIso();
  let newBalance = 0;

  await withDatabaseTransaction(database, async (transaction) => {
    const account =
      kind === 'debtor'
        ? await transaction.getFirstAsync<{
            total_amount: number;
            amount_paid: number;
            source_sale_id: string | null;
          }>(
            'SELECT total_amount, amount_paid, source_sale_id FROM debtor_accounts WHERE id = ?',
            id,
          )
        : await transaction.getFirstAsync<{
            total_amount: number;
            amount_paid: number;
            source_sale_id: string | null;
          }>(
            'SELECT total_amount, amount_paid, NULL AS source_sale_id FROM creditor_accounts WHERE id = ?',
            id,
          );
    if (!account) throw new Error('This account could not be found.');

    const total = Number(account.total_amount);
    const paid = Number(account.amount_paid);
    const remaining = Math.max(0, total - paid);
    if (amount > remaining) {
      throw new Error(`Payment cannot exceed the remaining balance of ${remaining.toLocaleString()}.`);
    }
    newBalance = remaining - amount;

    if (kind === 'debtor') {
      await transaction.runAsync(
        'UPDATE debtor_accounts SET amount_paid = amount_paid + ? WHERE id = ?',
        amount,
        id,
      );
      await transaction.runAsync(
        `INSERT INTO debtor_payments (id, debtor_id, amount, payment_method, paid_at, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        paymentId,
        id,
        amount,
        paymentMethod,
        timestamp,
        note.trim(),
      );
      if (account.source_sale_id) {
        await transaction.runAsync(
          'UPDATE sales SET amount_paid = MIN(total, amount_paid + ?) WHERE id = ?',
          amount,
          account.source_sale_id,
        );
        await enqueueChange(transaction, 'sale', account.source_sale_id, {
          id: account.source_sale_id,
          amountPaidDelta: amount,
        });
      }
    } else {
      await transaction.runAsync(
        'UPDATE creditor_accounts SET amount_paid = amount_paid + ? WHERE id = ?',
        amount,
        id,
      );
      await transaction.runAsync(
        `INSERT INTO creditor_payments (id, creditor_id, amount, payment_method, paid_at, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        paymentId,
        id,
        amount,
        paymentMethod,
        timestamp,
        note.trim(),
      );
    }

    await enqueueChange(transaction, `${kind}_payment`, paymentId, {
      id: paymentId,
      accountId: id,
      amount,
      paymentMethod,
      paidAt: timestamp,
      note: note.trim(),
    });
    await enqueueChange(transaction, kind, id, { id, amountPaidDelta: amount });
  });

  return newBalance;
}

export async function recordPurchase(input: PurchaseInput): Promise<void> {
  assertPositiveInteger(input.quantity, 'Quantity');
  assertNonNegativeInteger(input.unitCost, 'Unit cost');
  const product = (await getProducts()).find((item) => item.id === input.productId);
  if (!product) throw new Error('Select a product before recording stock.');
  const total = input.quantity * input.unitCost;
  assertNonNegativeInteger(total, 'Purchase total');
  if (input.paymentMode === 'credit' && total === 0) {
    throw new Error('Credit purchases must have a total greater than zero.');
  }
  const amountPaid = input.paymentMode === 'credit' ? input.amountPaid : total;
  assertNonNegativeInteger(amountPaid, 'Amount paid');
  if (amountPaid > total) throw new Error('Amount paid cannot exceed the purchase total.');

  const database = await getDatabase();
  const purchaseId = createId();
  const creditorId = input.paymentMode === 'credit' ? createId() : null;
  const timestamp = nowIso();
  const purchase = {
    id: purchaseId,
    productId: product.id,
    productName: product.name,
    supplierName: input.supplierName.trim(),
    quantity: input.quantity,
    unitCost: input.unitCost,
    totalAmount: total,
    amountPaid,
    paymentMode: input.paymentMode,
    destination: input.destination,
    createdAt: timestamp,
    dueDate: input.paymentMode === 'credit' ? input.dueDate : null,
    note: input.note.trim(),
  };

  if (!purchase.supplierName) throw new Error('Enter the supplier name.');
  if (input.paymentMode === 'credit' && amountPaid > 0 && !input.initialPaymentMethod) {
    throw new Error('Choose how the initial payment was made.');
  }

  await withDatabaseTransaction(database, async (transaction) => {
    const stockColumn = input.destination === 'shop' ? 'shop_stock' : 'warehouse_stock';
    await transaction.runAsync(
      `UPDATE products SET ${stockColumn} = ${stockColumn} + ?, cost_price = ?, updated_at = ? WHERE id = ?`,
      input.quantity,
      input.unitCost,
      timestamp,
      product.id,
    );
    await transaction.runAsync(
      `INSERT INTO purchases
       (id, product_id, product_name, supplier_name, quantity, unit_cost, total_amount,
        amount_paid, payment_mode, destination, created_at, due_date, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      purchase.id,
      purchase.productId,
      purchase.productName,
      purchase.supplierName,
      purchase.quantity,
      purchase.unitCost,
      purchase.totalAmount,
      purchase.amountPaid,
      purchase.paymentMode,
      purchase.destination,
      purchase.createdAt,
      purchase.dueDate,
      purchase.note,
    );
    await enqueueChange(transaction, 'purchase', purchaseId, purchase);
    await enqueueChange(transaction, 'product', product.id, {
      id: product.id,
      [`${stockColumn}Delta`]: input.quantity,
      costPrice: input.unitCost,
      updatedAt: timestamp,
    });

    if (creditorId) {
      const creditor = {
        id: creditorId,
        supplierName: purchase.supplierName,
        contact: input.supplierContact.trim(),
        description: `${purchase.quantity} × ${purchase.productName}`,
        totalAmount: total,
        amountPaid,
        createdAt: timestamp,
        dueDate: input.dueDate,
        note: purchase.note,
        sourcePurchaseId: purchaseId,
      };
      await transaction.runAsync(
        `INSERT INTO creditor_accounts
         (id, supplier_name, contact, description, total_amount, amount_paid, created_at, due_date, note, source_purchase_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        creditor.id,
        creditor.supplierName,
        creditor.contact,
        creditor.description,
        creditor.totalAmount,
        creditor.amountPaid,
        creditor.createdAt,
        creditor.dueDate,
        creditor.note,
        purchaseId,
      );

      if (amountPaid > 0) {
        const paymentId = createId();
        await transaction.runAsync(
          `INSERT INTO creditor_payments (id, creditor_id, amount, payment_method, paid_at, note)
           VALUES (?, ?, ?, ?, ?, 'Initial purchase payment')`,
          paymentId,
          creditor.id,
          amountPaid,
          input.initialPaymentMethod,
          timestamp,
        );
        await enqueueChange(transaction, 'creditor_payment', paymentId, {
          id: paymentId,
          accountId: creditor.id,
          amount: amountPaid,
          paymentMethod: input.initialPaymentMethod,
          paidAt: timestamp,
          note: 'Initial purchase payment',
        });
      }
      await enqueueChange(transaction, 'creditor', creditor.id, creditor);
    }
  });
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM app_settings',
  );
  const values = new Map(rows.map((row) => [row.setting_key, row.setting_value]));
  const rawConnection = values.get('printerConnection');
  const printerConnection: PrinterConnectionMode =
    rawConnection === 'system' || rawConnection === 'network' || rawConnection === 'bluetooth'
      ? rawConnection
      : DEFAULT_SETTINGS.printerConnection;
  return {
    businessName: values.get('businessName') ?? DEFAULT_SETTINGS.businessName,
    ownerName: values.get('ownerName') ?? DEFAULT_SETTINGS.ownerName,
    location: values.get('location') ?? DEFAULT_SETTINGS.location,
    weeklyTarget: Number(values.get('weeklyTarget') ?? DEFAULT_SETTINGS.weeklyTarget),
    receiptPrintingEnabled:
      (values.get('receiptPrintingEnabled') ?? String(DEFAULT_SETTINGS.receiptPrintingEnabled)) ===
      'true',
    printerConnection,
    printerName: values.get('printerName') ?? DEFAULT_SETTINGS.printerName,
    printerIp: values.get('printerIp') ?? DEFAULT_SETTINGS.printerIp,
    receiptPaperWidth:
      values.get('receiptPaperWidth') === '80mm' ? '80mm' : DEFAULT_SETTINGS.receiptPaperWidth,
    receiptHeaderTitle: values.get('receiptHeaderTitle') ?? DEFAULT_SETTINGS.receiptHeaderTitle,
    receiptPhone: values.get('receiptPhone') ?? DEFAULT_SETTINGS.receiptPhone,
    receiptSubtitle: values.get('receiptSubtitle') ?? DEFAULT_SETTINGS.receiptSubtitle,
    receiptFooterNote: values.get('receiptFooterNote') ?? DEFAULT_SETTINGS.receiptFooterNote,
    receiptShowCustomer:
      (values.get('receiptShowCustomer') ?? String(DEFAULT_SETTINGS.receiptShowCustomer)) === 'true',
    receiptShowCashier:
      (values.get('receiptShowCashier') ?? String(DEFAULT_SETTINGS.receiptShowCashier)) === 'true',
    receiptAutoPrint:
      (values.get('receiptAutoPrint') ?? String(DEFAULT_SETTINGS.receiptAutoPrint)) === 'true',
  };
}

export async function saveStoreSettings(settings: SettingsInput): Promise<void> {
  assertNonNegativeInteger(settings.weeklyTarget, 'Weekly target');
  if (!settings.businessName.trim()) throw new Error('Enter a business name.');

  const database = await getDatabase();
  const values = Object.entries({
    ...settings,
    businessName: settings.businessName.trim(),
    ownerName: settings.ownerName.trim(),
    location: settings.location.trim(),
    printerConnection: settings.printerConnection,
    printerName: settings.printerName.trim(),
    printerIp: settings.printerIp.trim(),
    receiptHeaderTitle: settings.receiptHeaderTitle.trim(),
    receiptPhone: settings.receiptPhone.trim(),
    receiptSubtitle: settings.receiptSubtitle.trim(),
    receiptFooterNote: settings.receiptFooterNote.trim(),
    weeklyTarget: String(settings.weeklyTarget),
    receiptPrintingEnabled: String(settings.receiptPrintingEnabled),
    receiptShowCustomer: String(settings.receiptShowCustomer),
    receiptShowCashier: String(settings.receiptShowCashier),
    receiptAutoPrint: String(settings.receiptAutoPrint),
  });
  await withDatabaseTransaction(database, async (transaction) => {
    for (const [key, value] of values) {
      const settingValue = String(value);
      await transaction.runAsync(
        `INSERT INTO app_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value`,
        key,
        settingValue,
      );
      await enqueueChange(transaction, 'setting', key, { key, value: settingValue });
    }
  });
}

export async function getThemePreference(): Promise<ThemePreference> {
  const database = await getDatabase(null);
  const row = await database.getFirstAsync<{ setting_value: string }>(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    'theme_mode',
  );
  return row?.setting_value === 'light' || row?.setting_value === 'dark'
    ? row.setting_value
    : 'system';
}

export async function saveThemePreference(preference: ThemePreference): Promise<void> {
  const database = await getDatabase(null);
  await database.runAsync(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES ('theme_mode', ?)
     ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value`,
    preference,
  );
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const database = await getDatabase();
  const settings = await getStoreSettings();
  const weekStart = new Date();
  const day = weekStart.getDay() || 7;
  weekStart.setDate(weekStart.getDate() - day + 1);
  weekStart.setHours(0, 0, 0, 0);

  const sales = await database.getFirstAsync<{
    cash_revenue: number;
    sales_count: number;
  }>(
    `SELECT COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN 0 ELSE total END), 0) AS cash_revenue,
            COUNT(*) AS sales_count
     FROM sales
     WHERE created_at >= ?`,
    weekStart.toISOString(),
  );
  const stock = await database.getFirstAsync<{
    product_count: number;
    total_stock: number;
    low_stock_count: number;
  }>(
    `SELECT COUNT(*) AS product_count,
            COALESCE(SUM(shop_stock + warehouse_stock), 0) AS total_stock,
            COALESCE(SUM(CASE WHEN shop_stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS low_stock_count
     FROM products`,
  );
  const debtors = await database.getFirstAsync<{ balance: number }>(
    'SELECT COALESCE(SUM(total_amount - amount_paid), 0) AS balance FROM debtor_accounts',
  );
  const cashRevenue = Number(sales?.cash_revenue ?? 0);
  const payments = await database.getFirstAsync<{ amount: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS amount FROM debtor_payments WHERE paid_at >= ?',
    weekStart.toISOString(),
  );
  const weeklyTarget = settings.weeklyTarget;
  return {
    cashRevenue: cashRevenue + Number(payments?.amount ?? 0),
    creditOutstanding: Number(debtors?.balance ?? 0),
    weeklyTarget,
    progressPercent: weeklyTarget > 0 ? Math.min(100, Math.round((cashRevenue / weeklyTarget) * 100)) : 0,
    productCount: Number(stock?.product_count ?? 0),
    totalStock: Number(stock?.total_stock ?? 0),
    lowStockCount: Number(stock?.low_stock_count ?? 0),
    salesCount: Number(sales?.sales_count ?? 0),
  };
}

export async function getRecentSales(limit = 4): Promise<RecentSale[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<RecentSaleRow>(
    `SELECT s.id, s.customer_name, s.payment_method, s.total,
            COUNT(i.id) AS item_count, s.created_at
     FROM sales s
     LEFT JOIN sale_items i ON i.sale_id = s.id
     GROUP BY s.id
     ORDER BY s.created_at DESC
     LIMIT ?`,
    limit,
  );
  return rows.map((row) => ({
    id: row.id,
    customerName: row.customer_name,
    paymentMethod: row.payment_method,
    total: Number(row.total),
    itemCount: Number(row.item_count),
    createdAt: row.created_at,
  }));
}

export async function getWeeklySalesTrend(): Promise<{ day: string; amount: number }[]> {
  const database = await getDatabase();
  const start = new Date();
  start.setDate(start.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  const rows = await database.getAllAsync<{ day: string; amount: number }>(
    `SELECT date(created_at, 'localtime') AS day, COALESCE(SUM(total), 0) AS amount
     FROM sales
     WHERE created_at >= ?
     GROUP BY date(created_at, 'localtime')`,
    start.toISOString(),
  );
  const amounts = new Map(rows.map((row) => [row.day, Number(row.amount)]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = localDateKey(date);
    return {
      day: date.toLocaleDateString('en', { weekday: 'short' }).slice(0, 1),
      amount: amounts.get(key) ?? 0,
    };
  });
}

export async function getReportsSummary(): Promise<{
  totalSales: number;
  cashCollected: number;
  debtorBalance: number;
  creditorBalance: number;
  transactionCount: number;
  topProducts: { name: string; quantity: number; revenue: number }[];
}> {
  const database = await getDatabase();
  const totals = await database.getFirstAsync<{
    total_sales: number;
    cash_collected: number;
    transaction_count: number;
  }>(
    `SELECT COALESCE(SUM(total), 0) AS total_sales,
            COALESCE(SUM(CASE WHEN payment_method = 'credit' THEN 0 ELSE total END), 0) AS cash_collected,
            COUNT(*) AS transaction_count
     FROM sales`,
  );
  const debtorPayments = await database.getFirstAsync<{ amount: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS amount FROM debtor_payments',
  );
  const debtors = await database.getFirstAsync<{ balance: number }>(
    'SELECT COALESCE(SUM(total_amount - amount_paid), 0) AS balance FROM debtor_accounts',
  );
  const creditors = await database.getFirstAsync<{ balance: number }>(
    'SELECT COALESCE(SUM(total_amount - amount_paid), 0) AS balance FROM creditor_accounts',
  );
  const topProducts = await database.getAllAsync<{
    name: string;
    quantity: number;
    revenue: number;
  }>(
    `SELECT product_name AS name, SUM(quantity) AS quantity, SUM(line_total) AS revenue
     FROM sale_items
     GROUP BY product_id
     ORDER BY quantity DESC
     LIMIT 5`,
  );
  return {
    totalSales: Number(totals?.total_sales ?? 0),
    cashCollected: Number(totals?.cash_collected ?? 0) + Number(debtorPayments?.amount ?? 0),
    debtorBalance: Number(debtors?.balance ?? 0),
    creditorBalance: Number(creditors?.balance ?? 0),
    transactionCount: Number(totals?.transaction_count ?? 0),
    topProducts: topProducts.map((item) => ({
      name: item.name,
      quantity: Number(item.quantity),
      revenue: Number(item.revenue),
    })),
  };
}

export async function getPendingSyncCount(businessId?: string): Promise<number> {
  const database = await getDatabase(businessId);
  const result = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM sync_outbox',
  );
  return Number(result?.count ?? 0);
}
