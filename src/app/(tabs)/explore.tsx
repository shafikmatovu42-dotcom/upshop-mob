import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AppPage, Panel, SectionHeading } from '@/components/mobile-ui';
import { useMobileTheme, type AppPalette } from '@/lib/theme-context';

const links = [
  { title: 'New sale', detail: 'Find products and check out', icon: '+', href: '/sale' as const },
  { title: 'Products', detail: 'Stock levels and stock intake', icon: '▦', href: '/products' as const },
  { title: 'Debtors', detail: 'Customer credit and payments', icon: '↓', href: '/debtors' as const },
  { title: 'Creditors', detail: 'Supplier balances and settlements', icon: '↑', href: '/creditors' as const },
  { title: 'Reports', detail: 'Sales, balances, and best sellers', icon: '▤', href: '/reports' as const },
  { title: 'Settings', detail: 'Store profile and receipt preferences', icon: '⚙', href: '/settings' as const },
];

export default function MoreScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const styles = createStyles(colors);

  return (
    <AppPage title="More" subtitle="All store tools, available from the menu and this page">
      <Panel>
        <SectionHeading
          title="Business tools"
          detail="Choose a screen. Records are saved to the local database, so core work continues offline."
        />
        <View style={styles.links}>
          {links.map((link) => (
            <Pressable
              accessibilityRole="button"
              key={link.title}
              onPress={() => router.push(link.href)}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
              <View style={styles.icon}>
                <Text style={styles.iconText}>{link.icon}</Text>
              </View>
              <View style={styles.linkText}>
                <Text style={styles.linkTitle}>{link.title}</Text>
                <Text style={styles.linkDetail}>{link.detail}</Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </Pressable>
          ))}
        </View>
      </Panel>
      <Text style={styles.note}>
        Records are stored locally for offline use and sync through your business account when online.
      </Text>
    </AppPage>
  );
}

const createStyles = (palette: AppPalette) => ({
  links: { gap: 8, marginTop: 13 },
  link: { minHeight: 62, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: palette.subtle, borderRadius: 13, paddingHorizontal: 10, borderWidth: 1, borderColor: palette.border },
  pressed: { opacity: 0.75 },
  icon: { width: 37, height: 37, borderRadius: 12, backgroundColor: palette.selected, alignItems: 'center' as const, justifyContent: 'center' as const, marginRight: 10 },
  iconText: { color: palette.primary, fontSize: 18, fontWeight: '900' as const },
  linkText: { flex: 1 },
  linkTitle: { color: palette.ink, fontSize: 12, fontWeight: '900' as const },
  linkDetail: { color: palette.muted, fontSize: 9, marginTop: 3 },
  arrow: { color: palette.muted, fontSize: 22 },
  note: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' as const },
});
