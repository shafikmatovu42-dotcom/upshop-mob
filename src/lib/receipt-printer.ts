import * as Print from 'expo-print';
import { Platform } from 'react-native';

import {
  DEFAULT_SETTINGS,
  type SalePaymentMethod,
  type StoreSettings,
} from '@/lib/local-database';

export type ReceiptLineItem = {
  name: string;
  quantity: number;
  unitPrice: number;
};

export type ReceiptPayload = {
  saleId: string;
  createdAt: string;
  customerName: string;
  paymentMethod: SalePaymentMethod;
  total: number;
  items: ReceiptLineItem[];
};

export type ReceiptAccountFallback = {
  businessName?: string | null;
  location?: string | null;
  fullName?: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMoney(amount: number): string {
  return `Shs ${Math.round(amount).toLocaleString('en-UG')}`;
}

function formatPaymentLabel(method: SalePaymentMethod): string {
  if (method === 'mobile_money') return 'Mobile money';
  if (method === 'credit') return 'Credit';
  return 'Cash';
}

export function resolveReceiptBrand(
  settings: StoreSettings,
  account?: ReceiptAccountFallback | null,
): {
  businessName: string;
  location: string;
  phone: string;
  subtitle: string;
  headerTitle: string;
  slogan: string;
  cashierName: string;
} {
  const savedBusiness = settings.businessName.trim();
  const accountBusiness = account?.businessName?.trim() || '';
  const businessName =
    savedBusiness && savedBusiness !== DEFAULT_SETTINGS.businessName
      ? savedBusiness
      : accountBusiness || savedBusiness || 'Your Business Name';

  const location = settings.location.trim() || account?.location?.trim() || '';
  const cashierName = settings.ownerName.trim() || account?.fullName?.trim() || '';

  return {
    businessName,
    location,
    phone: settings.receiptPhone.trim(),
    subtitle: settings.receiptSubtitle.trim(),
    headerTitle: settings.receiptHeaderTitle.trim(),
    slogan: settings.receiptFooterNote.trim(),
    cashierName,
  };
}

export function buildReceiptHtml(
  receipt: ReceiptPayload,
  settings: StoreSettings,
  account?: ReceiptAccountFallback | null,
): string {
  const widthMm = settings.receiptPaperWidth === '80mm' ? 80 : 58;
  const fontSize = widthMm === 80 ? '12px' : '10px';
  const brand = resolveReceiptBrand(settings, account);
  const dateLabel = new Date(receipt.createdAt).toLocaleString();

  const itemRows = receipt.items
    .map((item) => {
      const lineTotal = item.quantity * item.unitPrice;
      return `
        <tr>
          <td class="item-name">
            <div>${escapeHtml(item.name)}</div>
            <div class="item-meta">${item.quantity} × ${escapeHtml(formatMoney(item.unitPrice))}</div>
          </td>
          <td class="item-total">${escapeHtml(formatMoney(lineTotal))}</td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      @page { margin: 4mm; size: ${widthMm}mm auto; }
      body {
        font-family: 'Courier New', Courier, monospace;
        width: ${widthMm - 6}mm;
        margin: 0 auto;
        padding: 4px 0;
        color: #111827;
        font-size: ${fontSize};
        line-height: 1.35;
      }
      .center { text-align: center; }
      .brand { font-size: 1.25em; font-weight: 700; text-transform: uppercase; }
      .title { font-weight: 700; margin-top: 4px; letter-spacing: 0.5px; }
      .muted { color: #4B5563; font-size: 0.92em; margin-top: 2px; }
      .rule { border-top: 1px dashed #6B7280; margin: 7px 0; }
      .meta-row { display: flex; justify-content: space-between; gap: 6px; font-size: 0.92em; }
      table { width: 100%; border-collapse: collapse; }
      td { vertical-align: top; padding: 3px 0; }
      .item-name { padding-right: 6px; }
      .item-meta { color: #4B5563; font-size: 0.88em; }
      .item-total { text-align: right; white-space: nowrap; font-weight: 700; }
      .total-row { display: flex; justify-content: space-between; font-size: 1.15em; font-weight: 700; }
      .slogan { text-align: center; margin-top: 8px; font-size: 0.94em; font-style: italic; }
      .powered { text-align: left; margin-top: 10px; font-size: 0.78em; color: #6B7280; }
    </style>
  </head>
  <body>
    <div class="center">
      <div class="brand">${escapeHtml(brand.businessName)}</div>
      ${brand.location ? `<div class="muted">${escapeHtml(brand.location)}</div>` : ''}
      ${brand.phone ? `<div class="muted">Tel: ${escapeHtml(brand.phone)}</div>` : ''}
      ${brand.subtitle ? `<div class="muted">${escapeHtml(brand.subtitle)}</div>` : ''}
      ${brand.headerTitle ? `<div class="title">${escapeHtml(brand.headerTitle)}</div>` : ''}
    </div>
    <div class="rule"></div>
    <div class="meta-row"><span>Receipt</span><span>#${escapeHtml(receipt.saleId.slice(-6).toUpperCase())}</span></div>
    <div class="meta-row"><span>Date</span><span>${escapeHtml(dateLabel)}</span></div>
    ${settings.receiptShowCustomer ? `<div class="meta-row"><span>Customer</span><span>${escapeHtml(receipt.customerName || 'Walk-in customer')}</span></div>` : ''}
    ${settings.receiptShowCustomer ? `<div class="meta-row"><span>Payment</span><span>${escapeHtml(formatPaymentLabel(receipt.paymentMethod))}</span></div>` : ''}
    ${settings.receiptShowCashier && brand.cashierName ? `<div class="meta-row"><span>Cashier</span><span>${escapeHtml(brand.cashierName)}</span></div>` : ''}
    <div class="rule"></div>
    <table>${itemRows}</table>
    <div class="rule"></div>
    <div class="total-row">
      <span>TOTAL</span>
      <span>${escapeHtml(formatMoney(receipt.total))}</span>
    </div>
    ${brand.slogan ? `<div class="rule"></div><div class="slogan">${escapeHtml(brand.slogan)}</div>` : ''}
    <div class="powered">Powered by UPSHOP</div>
  </body>
</html>`;
}

export async function printReceipt(
  receipt: ReceiptPayload,
  settings: StoreSettings,
  account?: ReceiptAccountFallback | null,
): Promise<void> {
  const html = buildReceiptHtml(receipt, settings, account);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  await Print.printAsync({ html });
}
