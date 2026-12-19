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
  ShoppingBag,
} from 'lucide-react-native';
import { Screen } from '../../components/ui/Screen';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { useTheme } from '../../theme/ThemeProvider';
import { setAppLanguage } from '../../i18n';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { Radius, Spacing } from '../../theme/tokens';

const WEB_BASE = 'https://malikdairy-web.vercel.app';

export const CustomerProfileScreen: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const { profile, roles, activeMode, switchMode, signOut } = useAuthStore();

  const isHindi = i18n.language === 'hi';
  const canSwitchToAdmin = roles.includes('admin') || roles.includes('super_admin');

  const handleToggleLanguage = async (nextIsHindi: boolean) => {
    const lang = nextIsHindi ? 'hi' : 'en';
    await setAppLanguage(lang);
    if (isSupabaseConfigured && profile?.id) {
      await supabase.from('profiles').update({ preferred_language: lang }).eq('id', profile.id);
    }
  };

  const openWebPage = (path: string) => {
    Linking.openURL(`${WEB_BASE}${path}`).catch(() => {
      Alert.alert('Malik Dairy', `Unable to open ${WEB_BASE}${path}`);
    });
  };

  const handleLogout = () => {
    Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('auth.logout'), style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const initials = (profile?.full_name ?? 'MD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Screen>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.profile')}</Text>
        <BrandLogo size="sm" variant="symbol" showTagline={false} />
      </View>

      {/* Profile Identity Card */}
      <View style={[styles.identityCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.text }]}>
            {profile?.full_name ?? 'Malik Dairy Member'}
          </Text>
          <Text style={[styles.mobile, { color: colors.textSecondary }]}>
            {profile?.mobile_number ?? '+91'}
          </Text>
        </View>
      </View>

      {/* Dual-role Admin Switcher */}
      {canSwitchToAdmin && activeMode === 'customer' && (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => switchMode('admin')}
          style={[styles.switchBanner, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.switchBannerText}>{t('customer.switchToAdmin')}</Text>
          <ChevronRight size={18} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Account Shortcuts */}
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>{t('customer.accountSection')}</Text>
      <View style={[styles.group, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <MenuRow
          icon={<ShoppingBag size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('tabs.orders')}
          onPress={() => navigation.navigate('CustomerOrders')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<PackagePlus size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.requestBulkMilk')}
          onPress={() => navigation.navigate('BulkMilkRequest')}
          colors={colors}
          showBorder
        />
        <MenuRow
          icon={<MapPin size={18} color={colors.text} strokeWidth={1.7} />}
          label={t('customer.savedAddresses')}
          onPress={() => navigation.navigate('SavedAddresses')}
          colors={colors}
          showBorder={false}
        />
      </View>

      {/* Preferences — Language Toggle Only (Theme option removed) */}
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

      {/* Legal & Malik Dairy Website Links */}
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

      {/* Logout */}
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={handleLogout}
        style={[styles.logoutBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <LogOut size={18} color={colors.danger} strokeWidth={1.8} />
        <Text style={[styles.logoutText, { color: colors.danger }]}>{t('auth.logout')}</Text>
      </TouchableOpacity>

      <Text style={[styles.footerText, { color: colors.textMuted }]}>
        MALIK DAIRY • FRESHNESS YOU CAN TRUST
      </Text>
    </Screen>
  );
};

interface MenuRowProps {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  colors: any;
  showBorder: boolean;
  rightIcon?: React.ReactNode;
}

const MenuRow: React.FC<MenuRowProps> = ({ icon, label, onPress, colors, showBorder, rightIcon }) => (
  <TouchableOpacity
    activeOpacity={0.7}
    onPress={onPress}
    style={[
      styles.menuRow,
      showBorder && { borderBottomWidth: 1, borderBottomColor: colors.border },
    ]}
  >
    <View style={styles.rowLeft}>
      {icon}
      <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
    </View>
    {rightIcon ?? <ChevronRight size={17} color={colors.textMuted} />}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
  },
  mobile: {
    fontSize: 13,
    marginTop: 2,
  },
  switchBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
    marginBottom: Spacing.lg,
  },
  switchBannerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  group: {
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
    marginBottom: Spacing.lg,
  },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
  },
  langRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 1,
  },
  toggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langCode: {
    fontSize: 12,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radius.sm,
    borderWidth: 1,
    marginTop: Spacing.xs,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '600',
  },
  footerText: {
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.6,
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
  },
});
