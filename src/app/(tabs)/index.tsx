import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatShillings, PrimaryButton, ScreenHeader } from '@/components/mobile-ui';
import {
  DashboardSummary,
  DEFAULT_SETTINGS,
  getDashboardSummary,
  getRecentSales,
  getStoreSettings,
  getWeeklySalesTrend,
  RecentSale,
  StoreSettings,
} from '@/lib/local-database';
import { useScreenData } from '@/hooks/use-screen-data';
import { useAuth } from '@/lib/auth-context';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

const getQuickActions = (colors: AppPalette) => [
  { icon: '+', title: 'New sale', route: '/sale' as const, color: colors.selected, iconColor: colors.primary },
  { icon: '▦', title: 'Products', route: '/products' as const, color: colors.warningBackground, iconColor: colors.accent },
  { icon: '↓', title: 'Debtors', route: '/debtors' as const, color: colors.successBackground, iconColor: colors.green },
  { icon: '↑', title: 'Creditors', route: '/creditors' as const, color: colors.errorBackground, iconColor: colors.red },
];

type HomeData = {
  summary: DashboardSummary;
  recentSales: RecentSale[];
  settings: StoreSettings;
  trend: { day: string; amount: number }[];
};

const emptySummary: DashboardSummary = {
  cashRevenue: 0,
  creditOutstanding: 0,
  weeklyTarget: 0,
  progressPercent: 0,
  productCount: 0,
  totalStock: 0,
  lowStockCount: 0,
  salesCount: 0,
};

const initialHomeData: HomeData = {
  summary: emptySummary,
  recentSales: [],
  settings: DEFAULT_SETTINGS,
  trend: [],
};

type MetricCardProps = {
  label: string;
  value: string;
  detail: string;
  accent: string;
  icon: string;
};

function MetricCard({
  label,
  value,
  detail,
  accent,
  icon,
  styles,
}: MetricCardProps & { styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={[styles.metricCard, { borderLeftColor: accent }]}>
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        <View style={[styles.metricIcon, { backgroundColor: `${accent}15` }]}>
          <Text style={[styles.metricIconText, { color: accent }]}>{icon}</Text>
        </View>
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const quickActions = getQuickActions(colors);
  const { user, isSyncing, catalogRevision } = useAuth();
  const loadHomeData = useCallback(async (): Promise<HomeData> => {
    const [summary, recentSales, settings, trend] = await Promise.all([
      getDashboardSummary(),
      getRecentSales(),
      getStoreSettings(),
      getWeeklySalesTrend(),
    ]);
    return { summary, recentSales, settings, trend };
  }, []);
  const { data, loading, error, refresh } = useScreenData(loadHomeData, initialHomeData, catalogRevision);
  const maxDailySales = Math.max(1, ...data.trend.map((item) => item.amount));
  const weeklySales = data.trend.map((item) => ({
    day: item.day,
    height: item.amount > 0 ? Math.max(8, Math.round((item.amount / maxDailySales) * 100)) : 0,
  }));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Home" home />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>Local data could not be loaded: {error}</Text>
            <PrimaryButton label="Try again" onPress={() => void refresh()} />
          </View>
        ) : null}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.activePill}>
              <View style={styles.onlineDot} />
              <Text style={styles.activeText}>
                {loading ? 'LOADING LOCAL DATA' : isSyncing ? 'SYNCING BUSINESS DATA' : 'OFFLINE-READY'}
              </Text>
            </View>
              <Text style={styles.sampleBadge}>{user?.role === 'agent' ? 'AGENT ACCOUNT' : 'BUSINESS ACCOUNT'}</Text>
          </View>
            <Text style={styles.heroTitle}>{user?.businessName || data.settings.businessName}</Text>
            <Text style={styles.heroSubtitle}>{user?.location || data.settings.location || 'Offline-first store manager'}</Text>
          <View style={styles.heroDivider} />
          <View style={styles.heroFooter}>
            <Text style={styles.heroFooterLabel}>LOCAL DATABASE</Text>
            <Text style={styles.heroFooterValue}>
              {data.summary.productCount} products · {data.summary.salesCount} sales
            </Text>
          </View>
          <View style={styles.healthTrack}>
            <View style={[styles.healthFill, { width: '100%' }]} />
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Business overview</Text>
            <Text style={styles.sectionSubtitle}>Weekly performance at a glance</Text>
          </View>
          <View style={styles.periodPill}>
            <Text style={styles.periodText}>THIS WEEK  ⌄</Text>
          </View>
        </View>

        <View style={styles.metricsGrid}>
          <MetricCard
            styles={styles}
            label="Collected revenue"
            value={formatShillings(data.summary.cashRevenue)}
            detail="Sales and customer payments this week"
            accent={colors.primary}
            icon="↗"
          />
          <MetricCard
            styles={styles}
            label="Credit outstanding"
            value={formatShillings(data.summary.creditOutstanding)}
            detail="Customer balances outstanding"
            accent={colors.accent}
            icon="◷"
          />
          <MetricCard
            styles={styles}
            label="Progress rate"
            value={`${data.summary.progressPercent}%`}
            detail={
              data.summary.weeklyTarget > 0
                ? `Of ${formatShillings(data.summary.weeklyTarget)} weekly target`
                : 'Set a weekly target in Settings'
            }
            accent={colors.green}
            icon="%"
          />
          <MetricCard
            styles={styles}
            label="Items in stock"
            value={data.summary.totalStock.toLocaleString()}
            detail={`${data.summary.productCount} products · ${data.summary.lowStockCount} low`}
            accent={colors.accent}
            icon="▦"
          />
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Quick access</Text>
            <Text style={styles.sectionSubtitle}>Common store tasks</Text>
          </View>
        </View>
        <View style={styles.actionsGrid}>
          {quickActions.map((action) => (
            <Pressable
              accessibilityRole="button"
              key={action.title}
              onPress={() => router.push(action.route)}
              style={({ pressed }) => [styles.actionCard, pressed && styles.actionPressed]}>
              <View style={[styles.actionIcon, { backgroundColor: action.color }]}>
                <Text style={[styles.actionIconText, { color: action.iconColor }]}>{action.icon}</Text>
              </View>
              <Text style={styles.actionTitle}>{action.title}</Text>
              <Text style={styles.actionArrow}>›</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.analyticsCard}>
          <View style={styles.analyticsHeading}>
            <View>
              <Text style={styles.sectionTitle}>Sales performance</Text>
              <Text style={styles.sectionSubtitle}>Revenue trend · last 7 days</Text>
            </View>
            <View style={styles.trendBadge}>
              <Text style={styles.trendText}>
                {data.summary.weeklyTarget > 0 ? `${data.summary.progressPercent}% of target` : 'LOCAL'}
              </Text>
            </View>
          </View>
          <View style={styles.chart}>
            {weeklySales.map((item, index) => (
              <View key={`${item.day}-${index}`} style={styles.chartColumn}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      { height: `${item.height}%` },
                      index === 6 && styles.activeBar,
                    ]}
                  />
                </View>
                <Text style={[styles.chartDay, index === 6 && styles.activeChartDay]}>{item.day}</Text>
              </View>
            ))}
          </View>
          <View style={styles.chartLegend}>
            <View style={styles.legendDot} />
            <Text style={styles.legendText}>Daily revenue</Text>
            <Text style={styles.chartTotal}>
              {formatShillings(data.trend.reduce((total, item) => total + item.amount, 0))}
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Recent sales</Text>
            <Text style={styles.sectionSubtitle}>Latest transactions saved on this device</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push('/reports')}>
            <Text style={styles.viewAll}>View reports</Text>
          </Pressable>
        </View>
        <View style={styles.salesCard}>
          {data.recentSales.length === 0 ? (
            <Text style={styles.emptySales}>Your recent sales will appear here.</Text>
          ) : (
            data.recentSales.map((sale, index) => (
              <View
                key={sale.id}
                style={[styles.saleRow, index < data.recentSales.length - 1 && styles.saleDivider]}>
                <View style={styles.saleAvatar}>
                  <Text style={styles.saleInitials}>{sale.customerName.slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={styles.saleInfo}>
                  <Text style={styles.saleName}>{sale.customerName}</Text>
                  <Text style={styles.saleDetail}>
                    {sale.itemCount} items · {new Date(sale.createdAt).toLocaleString()}
                  </Text>
                </View>
                <Text style={styles.saleAmount}>{formatShillings(sale.total)}</Text>
              </View>
            ))
          )}
        </View>
        <Text style={styles.footerNote}>UPSHOP  ·  Your business, in one place</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppPalette) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  errorBanner: {
    gap: 8,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.errorBackground,
    borderWidth: 1,
    borderColor: colors.red,
  },
  errorText: {
    color: colors.red,
    fontSize: 11,
    lineHeight: 16,
  },
  actionPressed: {
    opacity: 0.75,
  },
  emptySales: {
    paddingVertical: 18,
    color: colors.muted,
    fontSize: 11,
    textAlign: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: {
    color: colors.onPrimary,
    fontSize: 23,
    fontWeight: '900',
  },
  brandName: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  brandCaption: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 2,
  },
  profile: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.selected,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitials: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  hero: {
    backgroundColor: colors.primary,
    borderRadius: 24,
    padding: 20,
    marginBottom: 24,
    overflow: 'hidden',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.green,
  },
  activeText: {
    color: colors.onPrimary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sampleBadge: {
    color: colors.accent,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: colors.onPrimary,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.17)',
    marginTop: 20,
    marginBottom: 13,
  },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 9,
  },
  heroFooterLabel: {
    color: colors.onPrimary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  heroFooterValue: {
    color: colors.onPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  healthTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  healthFill: {
    width: '92%',
    height: '100%',
    backgroundColor: colors.green,
    borderRadius: 4,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '900',
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 4,
  },
  periodPill: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  periodText: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  metricCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 145,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderLeftWidth: 4,
    padding: 14,
    shadowColor: colors.ink,
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  metricTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  metricIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
  },
  metricIconText: {
    fontSize: 16,
    fontWeight: '900',
  },
  metricValue: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 12,
    letterSpacing: -0.5,
  },
  metricDetail: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 4,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  actionCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 145,
    minHeight: 65,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  actionIconText: {
    fontSize: 20,
    fontWeight: '800',
  },
  actionTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
  },
  actionArrow: {
    color: colors.muted,
    fontSize: 22,
    marginLeft: 4,
  },
  analyticsCard: {
    backgroundColor: colors.card,
    borderRadius: 19,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  analyticsHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trendBadge: {
    backgroundColor: colors.successBackground,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  trendText: {
    color: colors.green,
    fontSize: 10,
    fontWeight: '900',
  },
  chart: {
    height: 142,
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingTop: 18,
    paddingHorizontal: 2,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginHorizontal: 5,
  },
  barTrack: {
    width: '100%',
    height: 103,
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: colors.subtle,
    borderRadius: 8,
    overflow: 'hidden',
  },
  bar: {
    width: '68%',
    backgroundColor: colors.selected,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
  activeBar: {
    backgroundColor: colors.primary,
  },
  chartDay: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 8,
  },
  activeChartDay: {
    color: colors.primary,
    fontWeight: '900',
  },
  chartLegend: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 14,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginRight: 7,
  },
  legendText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  chartTotal: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '900',
  },
  viewAll: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  salesCard: {
    backgroundColor: colors.card,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 13,
    marginBottom: 10,
  },
  saleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  saleDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  saleAvatar: {
    width: 36,
    height: 36,
    borderRadius: 13,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  saleInitials: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  saleInfo: {
    flex: 1,
  },
  saleName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  saleDetail: {
    color: colors.muted,
    fontSize: 9,
    marginTop: 4,
  },
  saleAmount: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: '900',
    marginLeft: 6,
  },
  footerNote: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
    letterSpacing: 0.5,
  },
});
