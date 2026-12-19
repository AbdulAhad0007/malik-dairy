import React from 'react';
import { Alert, Linking, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import {
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  Info,
  LogOut,
  MapPin,
  PackagePlus,
  ShieldCheck,
  Sliders,
} from 'lucide-react-native';
import { Screen } from '../../components/ui/Screen';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { setAppLanguage } from '../../i18n';
import { Radius, Spacing } from '../../theme/tokens';

const WEB_BASE = 'https://malikdairy-web.vercel.app';

export const AdminMoreScreen: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const { roles, switchMode, signOut } = useAuthStore();

  const isHindi = i18n.language === 'hi';
  const isSuperAdmin = roles.includes('super_admin');

  const openWebPage = (path: string) => {
    Linking.openURL(`${WEB_BASE}${path}`).catch(() => {
      Alert.alert('Malik Dairy', `Unable to open ${WEB_BASE}${path}`);
    });
  };

  const handleToggleLanguage = async (nextIsHindi: boolean) => {
    await setAppLanguage(nextIsHindi ? 'hi' : 'en');
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.more')}</Text>
        <BrandLogo size="sm" variant="symbol" showTagline={false} />
      </View>

      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>{t('customer.operationsSection')}</Text>
      <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <MenuRow
          icon={<PackagePlus size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.requestBulkMilk')}
          onPress={() => navigation.navigate('AdminBulkRequests')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<MapPin size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('admin.liveDeliveryMap')}
          onPress={() => navigation.navigate('AdminLiveMap')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<Sliders size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('admin.productsPricing')}
          onPress={() => navigation.navigate('AdminInventoryProducts')}
          colors={colors}
          showBorder={isSuperAdmin}
        />
        {isSuperAdmin && (
          <MenuRow
            icon={<ShieldCheck size={18} color={colors.text} strokeWidth={1.7} />}
            label={t('admin.staffManagement')}
            onPress={() => navigation.navigate('SuperAdminControl')}
            colors={colors}
            showBorder={false}
          />
        )}
      </View>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => switchMode('customer')}
        style={[styles.switchBanner, { backgroundColor: colors.primary }]}
      >
        <Text style={styles.switchBannerText}>{t('customer.switchToCustomer')}</Text>
        <ChevronRight size={18} color="#FFFFFF" />
      </TouchableOpacity>

      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>{t('customer.preferencesSection')}</Text>
      <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={styles.langRow}>
          <View style={styles.rowLeft}>
            <Globe size={18} color={colors.text} strokeWidth={1.7} />
            <View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.language')}</Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                {isHindi ? 'हिन्दी (Hindi)' : 'English'}
              </Text>
            </View>
          </View>
          <View style={styles.toggleWrap}>
            <Text style={[styles.langCode, { color: !isHindi ? colors.primary : colors.textMuted }]}>EN</Text>
            <Switch
              value={isHindi}
              onValueChange={handleToggleLanguage}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
            <Text style={[styles.langCode, { color: isHindi ? colors.primary : colors.textMuted }]}>हि</Text>
          </View>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>{t('customer.legalSection')}</Text>
      <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <MenuRow
          icon={<Info size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.aboutMalikDairy')}
          rightIcon={<ExternalLink size={15} color={colors.textMuted} />}
          onPress={() => openWebPage('/about')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<ShieldCheck size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.privacyPolicy')}
          rightIcon={<ExternalLink size={15} color={colors.textMuted} />}
          onPress={() => openWebPage('/privacy')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<FileText size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.termsConditions')}
          rightIcon={<ExternalLink size={15} color={colors.textMuted} />}
          onPress={() => openWebPage('/terms')}
          colors={colors}
          showBorder={false}
        />
      </View>

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() =>
          Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('auth.logout'), style: 'destructive', onPress: () => signOut() },
          ])
        }
        style={[styles.logoutBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <LogOut size={18} color={colors.danger} strokeWidth={1.8} />
        <Text style={[styles.logoutText, { color: colors.danger }]}>{t('auth.logout')}</Text>
      </TouchableOpacity>
    </Screen>
  );
};

const MenuRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  colors: any;
  showBorder: boolean;
  rightIcon?: React.ReactNode;
}> = ({ icon, label, onPress, colors, showBorder, rightIcon }) => (
  <TouchableOpacity
    activeOpacity={0.7}
    onPress={onPress}
    style={[styles.menuRow, showBorder && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
  >
    <View style={styles.rowLeft}>
      {icon}
      <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
    </View>
    {rightIcon ?? <ChevronRight size={17} color={colors.textMuted} />}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.lg },
  heading: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: Spacing.sm, marginLeft: 2 },
  group: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden', marginBottom: Spacing.lg },
  menuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg },
  langRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: Spacing.lg },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 1 },
  toggleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  langCode: { fontSize: 12, fontWeight: '700' },
  switchBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, borderRadius: Radius.sm, marginBottom: Spacing.lg },
  switchBannerText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: Radius.sm, borderWidth: 1, marginTop: Spacing.xs },
  logoutText: { fontSize: 15, fontWeight: '600' },
});
