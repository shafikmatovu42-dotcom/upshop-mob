import {
  applyCloudProducts,
  applyCloudBusinessRecords,
  getBusinessRecordForSync,
  getPendingChanges,
  getProductForSync,
  getPendingSyncCount,
  removePendingChange,
  setPendingChangeError,
  updateProductPhotoDetails,
  type CloudProduct,
  type CloudBusinessRecord,
  type Product,
  type SyncEntityType,
} from '@/lib/local-database';
import { getSupabase } from '@/lib/supabase';

type CloudProductRow = CloudProduct & {
  business_id: string;
};

type SyncResult = {
  pendingCount: number;
  error: string | null;
};

const syncsByBusiness = new Map<string, Promise<SyncResult>>();
const PRODUCT_PHOTO_BUCKET = 'product-photos';
const PRODUCT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};
const SYNC_ENTITY_TYPES = new Set<SyncEntityType>([
  'sale',
  'debtor',
  'debtor_payment',
  'creditor',
  'creditor_payment',
  'purchase',
]);

function isValidTimestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function decodeBase64(value: string): ArrayBuffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((value.length * 3) / 4) - padding;
  if (byteLength < 0 || byteLength > PRODUCT_PHOTO_MAX_BYTES) {
    throw new Error('Product photos must be 5 MiB or smaller.');
  }

  const buffer = new ArrayBuffer(byteLength);
  const bytes = new Uint8Array(buffer);
  let accumulator = 0;
  let bitCount = 0;
  let byteIndex = 0;

  for (const character of value) {
    if (character === '=') break;
    const sextet = alphabet.indexOf(character);
    if (sextet < 0) throw new Error('The selected product photo has invalid image data.');

    accumulator = (accumulator << 6) | sextet;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes[byteIndex] = (accumulator >>> bitCount) & 0xff;
      byteIndex += 1;
      accumulator &= (1 << bitCount) - 1;
    }
  }

  if (byteIndex !== byteLength) throw new Error('The selected product photo could not be decoded.');
  return buffer;
}

async function uploadProductPhoto(
  businessId: string,
  product: Product,
): Promise<string | null> {
  if (!product.photoData) return product.imagePath;

  const match = /^data:(image\/(?:jpeg|png|webp|avif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    product.photoData,
  );
  if (!match) {
    throw new Error('Choose a JPEG, PNG, WebP, or AVIF product photo.');
  }

  const [, contentType, base64] = match;
  const file = decodeBase64(base64);
  const extension = PHOTO_EXTENSIONS[contentType];
  const path = `${businessId}/${product.id}/main.${extension}`;
  const { error } = await getSupabase()
    .storage
    .from(PRODUCT_PHOTO_BUCKET)
    .upload(path, file, { contentType, upsert: true });
  if (error) throw new Error(`Product photo upload failed: ${error.message}`);
  return path;
}

async function createProductPhotoUrl(imagePath: string | null): Promise<string | null> {
  if (!imagePath) return null;
  const { data, error } = await getSupabase()
    .storage
    .from(PRODUCT_PHOTO_BUCKET)
    .createSignedUrl(imagePath, 60 * 60 * 24);
  if (error) throw new Error(`Could not create a product photo link: ${error.message}`);
  return data.signedUrl;
}

async function syncProducts(businessId: string): Promise<SyncResult> {
  const supabase = getSupabase();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) throw new Error('Sign in before syncing this business.');

  const authUser = sessionData.session.user;
  const appMetadata = authUser.app_metadata ?? {};
  const actualBusinessId = appMetadata.account_role === 'agent'
    ? appMetadata.admin_id
    : authUser.id;
  if (actualBusinessId !== businessId) {
    throw new Error('The signed-in account is not a member of this business.');
  }

  const changes = await getPendingChanges(businessId);
  let firstError: string | null = null;
  for (const change of changes) {
    try {
      if (change.entity_type === 'product') {
        if (change.operation !== 'upsert') {
        await removePendingChange(change.id, businessId);
        continue;
        }

        const product = await getProductForSync(change.entity_id, businessId);
        if (!product) throw new Error('The locally saved product is missing.');

        const { data: remote, error: readError } = await supabase
        .from('products')
        .select('updated_at, image_path')
        .eq('id', product.id)
        .eq('business_id', businessId)
        .maybeSingle();
        if (readError) throw new Error(`Could not check the cloud product: ${readError.message}`);
        if (remote && isValidTimestamp(remote.updated_at) > isValidTimestamp(product.updatedAt)) {
        throw new Error(
          `${product.name} was updated on another device. Refresh the catalogue before changing its stock.`,
        );
        }

        const imagePath =
        (await uploadProductPhoto(businessId, product)) ??
        remote?.image_path ??
        null;
        const cloudProduct = {
        name: product.name,
        category: product.category || 'General',
        type: product.variant || 'Standard',
        price: product.sellingPrice,
        buying_price: product.costPrice,
        warehouse_stock: product.warehouseStock,
        shop_stock: product.shopStock,
        min_stock_level: product.lowStockThreshold,
        image_path: imagePath,
        updated_at: product.updatedAt,
        };
        const writeResult = remote
        ? await supabase
            .from('products')
            .update(cloudProduct)
            .eq('id', product.id)
            .eq('business_id', businessId)
        : await supabase
            .from('products')
            .insert({
              ...cloudProduct,
              id: product.id,
              business_id: businessId,
              created_at: product.createdAt,
            });
        const { error: writeError } = writeResult;
        if (writeError) throw new Error(`Product upload failed: ${writeError.message}`);
        const photoUrl = await createProductPhotoUrl(imagePath);
        await updateProductPhotoDetails(product.id, imagePath, photoUrl, businessId);
        await removePendingChange(change.id, businessId);
      } else if (change.entity_type === 'sale_item' || change.entity_type === 'setting') {
        await removePendingChange(change.id, businessId);
      } else if (SYNC_ENTITY_TYPES.has(change.entity_type as SyncEntityType)) {
        const entityType = change.entity_type as SyncEntityType;
        const payload = await getBusinessRecordForSync(entityType, change.entity_id, businessId);
        if (!payload) throw new Error(`The locally saved ${entityType.replace('_', ' ')} is missing.`);

        if (entityType === 'debtor' && payload.sourceId) {
        await removePendingChange(change.id, businessId);
        continue;
        }

        const { error: writeError } = await supabase
        .from('business_sync_records')
        .upsert(
          {
            business_id: businessId,
            entity_type: entityType,
            entity_id: change.entity_id,
            payload,
            updated_at: new Date().toISOString(),
            is_deleted: false,
          },
          { onConflict: 'business_id,entity_type,entity_id' },
        );
        if (writeError) throw new Error(`Could not sync ${entityType.replace('_', ' ')}: ${writeError.message}`);
        await removePendingChange(change.id, businessId);
      } else {
        throw new Error(`The ${change.entity_type} record is not supported by cloud sync.`);
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not sync this change.';
      firstError ??= message;
      await setPendingChangeError(change.id, message, businessId);
    }
  }

  const { data: cloudProducts, error: downloadError } = await supabase
    .from('products')
    .select(
      'id, business_id, name, category, type, price, buying_price, shop_stock, warehouse_stock, min_stock_level, image_path, created_at, updated_at',
    )
    .eq('business_id', businessId)
    .order('updated_at', { ascending: true });
  if (downloadError) throw new Error(`Could not download the product catalogue: ${downloadError.message}`);

  const remoteProducts = (cloudProducts ?? []) as CloudProductRow[];
  const imagePaths = [...new Set(
    remoteProducts
      .map((product) => product.image_path)
      .filter((imagePath): imagePath is string => Boolean(imagePath)),
  )];
  const photoUrlByPath = new Map<string, string>();
  if (imagePaths.length > 0) {
    const { data: signedPhotos, error: photoError } = await supabase
      .storage
      .from(PRODUCT_PHOTO_BUCKET)
      .createSignedUrls(imagePaths, 60 * 60 * 24);
    if (photoError) {
      firstError ??= `Could not create product photo links: ${photoError.message}`;
    } else {
      for (const photo of signedPhotos ?? []) {
        if (photo.error) {
          firstError ??= `Could not create a product photo link: ${photo.error}`;
        } else if (photo.path && photo.signedUrl) {
          photoUrlByPath.set(photo.path, photo.signedUrl);
        }
      }
    }
  }
  await applyCloudProducts(
    remoteProducts.map((product) => ({
      ...product,
      photo_url: product.image_path ? photoUrlByPath.get(product.image_path) ?? null : null,
    })),
    businessId,
  );
  const cloudRecords: CloudBusinessRecord[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from('business_sync_records')
      .select('business_id, entity_type, entity_id, payload, updated_at, is_deleted')
      .eq('business_id', businessId)
      .order('updated_at', { ascending: true })
      .range(offset, offset + 999);
    if (error) throw new Error(`Could not download business records: ${error.message}`);
    cloudRecords.push(...((data ?? []) as CloudBusinessRecord[]));
    if (!data || data.length < 1000) break;
  }
  await applyCloudBusinessRecords(cloudRecords, businessId);
  return {
    pendingCount: await getPendingSyncCount(businessId),
    error: firstError,
  };
}

export function syncProductCatalog(businessId: string): Promise<SyncResult> {
  const existingSync = syncsByBusiness.get(businessId);
  if (existingSync) return existingSync;

  const sync = syncProducts(businessId).finally(() => {
    if (syncsByBusiness.get(businessId) === sync) {
      syncsByBusiness.delete(businessId);
    }
  });
  syncsByBusiness.set(businessId, sync);
  return sync;
}
