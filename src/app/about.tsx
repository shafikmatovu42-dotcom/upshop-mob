import Constants from 'expo-constants';
import { Text, View } from 'react-native';

import { AppPage, Panel, SectionHeading } from '@/components/mobile-ui';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

const features = [
  'Dashboard Overview',
  'Inventory Management',
  'Store Management',
  'Point of Sale (POS)',
  'Sales Tracking',
  'Performance Analytics',
  'Business Intelligence & Targets',
  'Returns Management',
  'Operational Period Management',
  'Business Reporting',
  'Business Performance Monitoring',
];

const principles = [
  { title: 'Speed', detail: 'Fast, responsive tools for everyday business operations.' },
  { title: 'Reliability', detail: 'Dependable records with offline-first data storage.' },
  { title: 'Simplicity', detail: 'An intuitive experience that is easy to learn.' },
  { title: 'Scalability', detail: 'A practical foundation that grows with your business.' },
];

export default function AboutScreen() {
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <AppPage title="About" subtitle="Learn more about UPshop Management">
      <Panel>
        <View style={styles.brandCard}>
          <Text style={styles.brandTitle}>UPshop Management</Text>
          <Text style={styles.brandSubtitle}>Your business, in one place</Text>
        </View>
        <Text style={styles.paragraph}>
          UPshop Management is a business management solution designed to help entrepreneurs,
          retailers, and small-to-medium enterprises organize their daily operations. It brings
          essential business tools together to simplify work, improve accuracy, and support better
          decisions.
        </Text>
        <Text style={styles.mutedParagraph}>
          Manage different parts of your business from one place while keeping core records
          available on this device when you are offline.
        </Text>
      </Panel>

      <Panel>
        <SectionHeading title="Key features" />
        <View style={styles.featureGrid}>
          {features.map((feature) => (
            <View key={feature} style={styles.feature}>
              <View style={styles.featureDot} />
              <Text style={styles.featureText}>{feature}</Text>
            </View>
          ))}
        </View>
      </Panel>

      <Panel>
        <SectionHeading title="Technology & philosophy" detail="Built with a focus on" />
        <View style={styles.principles}>
          {principles.map((principle) => (
            <View key={principle.title} style={styles.principle}>
              <Text style={styles.principleTitle}>{principle.title}</Text>
              <Text style={styles.principleDetail}>{principle.detail}</Text>
            </View>
          ))}
        </View>
      </Panel>

      <Panel>
        <SectionHeading title="Developer information" />
        <View style={styles.developer}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>MS</Text>
          </View>
          <View>
            <Text style={styles.developerLabel}>DEVELOPER</Text>
            <Text style={styles.developerName}>Matovu Shafik</Text>
          </View>
        </View>
        <Text style={styles.paragraph}>
          Designed and developed to deliver practical, affordable, and scalable digital tools for
          businesses. The mission is to empower entrepreneurs by streamlining operations, enhancing
          efficiency, and supporting sustainable growth.
        </Text>
        <Text style={styles.contactHeading}>CONTACT INFORMATION</Text>
        <ContactRow label="Primary" value="+256 709 889 228" styles={styles} />
        <ContactRow label="Alternative" value="+256 767 129 079" styles={styles} />
        <ContactRow label="Email" value="shafikmatovuv2@gmail.com" styles={styles} />
        <Text style={styles.mutedParagraph}>
          Contact us for technical support, installation, customization, maintenance, feature
          requests, upgrades, partnerships, or general business inquiries.
        </Text>
        <Text style={styles.feedback}>
          Your feedback and suggestions help improve UPshop Management.
        </Text>
      </Panel>

      <Panel>
        <Text style={styles.thanks}>
          Thank you for choosing UPshop Management as your trusted business companion.
        </Text>
        <Text style={styles.version}>●  System v{version}</Text>
      </Panel>
    </AppPage>
  );
}

function ContactRow({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.contactRow}>
      <Text style={styles.contactIcon}>{label === 'Email' ? '✉' : '☎'}</Text>
      <View>
        <Text style={styles.contactLabel}>{label}</Text>
        <Text style={styles.contactValue}>{value}</Text>
      </View>
    </View>
  );
}

const createStyles = (palette: AppPalette) => ({
  brandCard: {
    backgroundColor: palette.primary,
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
  },
  brandTitle: { color: palette.onPrimary, fontSize: 20, fontWeight: '900' as const },
  brandSubtitle: { color: palette.onPrimary, fontSize: 11, marginTop: 5, opacity: 0.8 },
  paragraph: { color: palette.ink, fontSize: 12, lineHeight: 19 },
  mutedParagraph: { color: palette.muted, fontSize: 11, lineHeight: 17, marginTop: 12 },
  featureGrid: { gap: 10, marginTop: 12 },
  feature: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9 },
  featureDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.primary },
  featureText: { color: palette.ink, fontSize: 11, fontWeight: '700' as const, flex: 1 },
  principles: { gap: 10, marginTop: 12 },
  principle: {
    borderLeftWidth: 3,
    borderLeftColor: palette.primary,
    paddingVertical: 5,
    paddingLeft: 10,
  },
  principleTitle: { color: palette.primary, fontSize: 12, fontWeight: '900' as const },
  principleDetail: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  developer: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    padding: 11,
    backgroundColor: palette.subtle,
    borderRadius: 13,
    marginTop: 10,
    marginBottom: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: palette.selected,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  avatarText: { color: palette.primary, fontSize: 18, fontWeight: '900' as const },
  developerLabel: { color: palette.muted, fontSize: 8, fontWeight: '900' as const, letterSpacing: 1 },
  developerName: { color: palette.primary, fontSize: 16, fontWeight: '900' as const, marginTop: 3 },
  contactHeading: {
    color: palette.muted,
    fontSize: 9,
    fontWeight: '900' as const,
    letterSpacing: 0.8,
    marginTop: 16,
    marginBottom: 8,
  },
  contactRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 11,
    backgroundColor: palette.subtle,
    borderRadius: 11,
    padding: 11,
    marginBottom: 7,
  },
  contactIcon: { color: palette.primary, fontSize: 16, fontWeight: '900' as const, width: 22 },
  contactLabel: { color: palette.muted, fontSize: 9, fontWeight: '800' as const },
  contactValue: { color: palette.ink, fontSize: 11, fontWeight: '700' as const, marginTop: 2 },
  feedback: { color: palette.primary, fontSize: 11, fontWeight: '700' as const, lineHeight: 16, marginTop: 10 },
  thanks: { color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' as const },
  version: { color: palette.green, fontSize: 11, fontWeight: '900' as const, textAlign: 'center' as const, marginTop: 13 },
});
