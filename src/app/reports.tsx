import { useCallback } from 'react';
import { Text, View } from 'react-native';

import {
  AppPage,
  EmptyState,
  formatShillings,
  Panel,
  SectionHeading,
} from '@/components/mobile-ui';
import { useScreenData } from '@/hooks/use-screen-data';
import { getReportsSummary } from '@/lib/local-database';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

type ReportsData = Awaited<ReturnType<typeof getReportsSummary>>;

const emptyReports: ReportsData = {
  totalSales: 0,
  cashCollected: 0,
  debtorBalance: 0,
  creditorBalance: 0,
  transactionCount: 0,
  topProducts: [],
};

export default function ReportsScreen() {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const loadReports = useCallback(() => getReportsSummary(), []);
  const { data, loading, error } = useScreenData(loadReports, emptyReports);

  return (
    <AppPage title="Reports" subtitle="Sales and balances calculated from this device">
      {error ? <Text style={styles.errorText}>Could not load reports: {error}</Text> : null}
      <Panel>
        <SectionHeading title="Business summary" detail="All recorded time · local records" />
        <View style={styles.summaryGrid}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Total sales</Text>
            <Text style={styles.summaryValue}>{formatShillings(data.totalSales)}</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Collected</Text>
            <Text style={styles.summaryValue}>{formatShillings(data.cashCollected)}</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Customer debt</Text>
            <Text style={[styles.summaryValue, styles.debtValue]}>
              {formatShillings(data.debtorBalance)}
            </Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Supplier debt</Text>
            <Text style={[styles.summaryValue, styles.creditValue]}>
              {formatShillings(data.creditorBalance)}
            </Text>
          </View>
        </View>
        <Text style={styles.transactionCount}>{data.transactionCount} sale transactions</Text>
      </Panel>

      <Panel>
        <SectionHeading title="Most sold products" detail="Ranked by units sold" />
        {loading && data.topProducts.length === 0 ? (
          <Text style={styles.mutedText}>Loading local report data…</Text>
        ) : data.topProducts.length === 0 ? (
          <EmptyState title="No sales yet" detail="Products will appear here after the first sale." />
        ) : (
          <View style={styles.topProducts}>
            {data.topProducts.map((product, index) => (
              <View key={product.name} style={styles.productRow}>
                <View style={styles.rank}>
                  <Text style={styles.rankText}>{index + 1}</Text>
                </View>
                <View style={styles.productInfo}>
                  <Text style={styles.productName}>{product.name}</Text>
                  <Text style={styles.mutedText}>{product.quantity} units sold</Text>
                </View>
                <Text style={styles.productRevenue}>{formatShillings(product.revenue)}</Text>
              </View>
            ))}
          </View>
        )}
      </Panel>
      <Text style={styles.offlineNote}>
        Reports use locally saved sales, payments, and inventory. They remain available offline.
      </Text>
    </AppPage>
  );
}

const createStyles = (palette: AppPalette) => ({
  summaryGrid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 9, marginTop: 13 },
  summaryCell: { width: '48%' as const, flexGrow: 1, backgroundColor: palette.subtle, borderRadius: 12, padding: 11 },
  summaryLabel: { color: palette.muted, fontSize: 9, fontWeight: '700' as const },
  summaryValue: { color: palette.ink, fontSize: 14, fontWeight: '900' as const, marginTop: 6 },
  debtValue: { color: palette.accent },
  creditValue: { color: palette.red },
  transactionCount: { color: palette.muted, fontSize: 10, marginTop: 12 },
  topProducts: { marginTop: 12 },
  productRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9, paddingVertical: 11, borderTopWidth: 1, borderTopColor: palette.border },
  rank: { width: 28, height: 28, borderRadius: 10, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const },
  rankText: { color: palette.primary, fontSize: 10, fontWeight: '900' as const },
  productInfo: { flex: 1 },
  productName: { color: palette.ink, fontSize: 11, fontWeight: '800' as const },
  productRevenue: { color: palette.ink, fontSize: 10, fontWeight: '900' as const },
  mutedText: { color: palette.muted, fontSize: 10, marginTop: 3 },
  offlineNote: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' as const },
  errorText: { color: palette.red, fontSize: 11, lineHeight: 16 },
});
