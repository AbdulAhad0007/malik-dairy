import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ArrowUpRight, Bell, Check, MapPin, PackagePlus } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/ui/Screen';
import { Button } from '../../components/ui/Button';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { ConfigBanner } from '../../components/ui/ConfigBanner';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { FRESH_MILK_QUANTITIES_ML, MOCK_ADDRESSES, MOCK_PRODUCTS } from '../../data/mockData';
import { Product, UserAddress } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

const DAIRY_ADDRESS = 'Samar Colony Near D block';
const DAIRY_MAPS_URL =
  'https://www.google.com/maps/dir/?api=1&destination=Samar+Colony+Near+D+block&travelmode=driving';

function formatQuantityLabel(ml: number): string {
  if (ml < 1000) return `${ml} ml`;
  const litres = ml / 1000;
  return litres === 1 ? '1 Litre' : `${litres} Litres`;
}

export const CustomerHomeScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const profile = useAuthStore((s) => s.profile);

  const [milkProduct, setMilkProduct] = useState<Product>(MOCK_PRODUCTS[0]);
  const [selectedMl, setSelectedMl] = useState<number>(1000);
  const [defaultAddress, setDefaultAddress] = useState<UserAddress | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setMilkProduct(MOCK_PRODUCTS[0]);
      setDefaultAddress(MOCK_ADDRESSES[0]);
      return;
    }
    if (!profile?.id) return;
    setRefreshing(true);
    try {
      const [{ data: prods }, { data: addrs }] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('sort_order').limit(1),
        supabase
          .from('user_addresses')
          .select('*')
          .eq('user_id', profile.id)
          .order('is_default', { ascending: false })
          .limit(1),
      ]);
      if (prods?.[0]) setMilkProduct(prods[0] as Product);
      if (addrs?.[0]) setDefaultAddress(addrs[0] as UserAddress);
    } finally {
      setRefreshing(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const baseRate = Number(milkProduct.current_price_per_unit ?? 90);
  const quantities =
    milkProduct.available_quantities_ml?.length === 6
      ? milkProduct.available_quantities_ml
      : FRESH_MILK_QUANTITIES_ML;

  const calculatePrice = (ml: number) => Math.round((baseRate * ml) / 1000);
  const selectedPrice = calculatePrice(selectedMl);

  return (
    <Screen refreshing={refreshing} onRefresh={loadData}>
      <ConfigBanner />

      {/* Top Brand Bar */}
      <View style={styles.topBar}>
        <BrandLogo size="sm" variant="horizontal" showTagline={false} />
        <TouchableOpacity
          onPress={() => navigation.navigate('Notifications')}
          style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('customer.notifications')}
        >
          <Bell size={18} color={colors.text} strokeWidth={1.8} />
        </TouchableOpacity>
      </View>

      {/* Greeting & Dairy Address with Google Maps Redirect Arrow */}
      <View style={styles.greetingBlock}>
        <Text style={[styles.greetingText, { color: colors.textSecondary }]}>
          {t('customer.welcomeBack', { name: profile?.full_name ?? 'Guest' })}
        </Text>
        <TouchableOpacity
          style={[
            styles.addressRow,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
          onPress={() => Linking.openURL(DAIRY_MAPS_URL)}
          activeOpacity={0.75}
          accessibilityLabel="Open directions to Samar Colony Near D block in Google Maps"
        >
          <MapPin size={14} color={colors.primary} strokeWidth={2} />
          <Text style={[styles.addressText, { color: colors.text }]} numberOfLines={1}>
            {DAIRY_ADDRESS}
          </Text>
          <View style={[styles.redirectBadge, { backgroundColor: colors.primary }]}>
            <ArrowUpRight size={14} color="#FFFFFF" strokeWidth={2.4} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Hero Headline */}
      <View style={styles.heroBlock}>
        <Text style={[styles.heroTitle, { color: colors.text }]}>{t('customer.heroTitle')}</Text>
        <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
          {t('customer.heroSubtitle')}
        </Text>
      </View>

      {/* Milk Listing Header */}
      <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('customer.freshMilk')}</Text>
          <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
            {t('customer.freshMilkSub')}
          </Text>
        </View>
        <View style={[styles.rateBadge, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.rateText, { color: colors.primary }]}>₹{baseRate}/L</Text>
        </View>
      </View>

      {/* 6 Quantity Variants List */}
      <View style={[styles.listContainer, { borderColor: colors.border }]}>
        {quantities.map((ml, index) => {
          const isSelected = selectedMl === ml;
          const price = calculatePrice(ml);
          const isLast = index === quantities.length - 1;

          return (
            <TouchableOpacity
              key={ml}
              activeOpacity={0.75}
              onPress={() => setSelectedMl(ml)}
              style={[
                styles.variantRow,
                {
                  backgroundColor: isSelected ? colors.primarySoft : colors.surface,
                  borderBottomColor: colors.border,
                  borderBottomWidth: isLast ? 0 : 1,
                },
              ]}
            >
              <View style={styles.variantLeft}>
                <Text style={[styles.qtyText, { color: colors.text }]}>{formatQuantityLabel(ml)}</Text>
                <Text style={[styles.variantDesc, { color: colors.textSecondary }]}>
                  {t('customer.pureMilkDesc')}
                </Text>
              </View>

              <View style={styles.variantRight}>
                <Text style={[styles.priceText, { color: colors.text }]}>₹{price}</Text>
                <View
                  style={[
                    styles.selectPill,
                    {
                      backgroundColor: isSelected ? colors.primary : colors.surface,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  {isSelected ? (
                    <View style={styles.selectedInner}>
                      <Check size={12} color="#FFFFFF" strokeWidth={2.5} />
                      <Text style={styles.selectPillTextActive}>{t('customer.selected')}</Text>
                    </View>
                  ) : (
                    <Text style={[styles.selectPillText, { color: colors.primary }]}>{t('customer.select')}</Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Proceed to Order Selected Quantity */}
      <Button
        title={t('customer.orderNow', { qty: formatQuantityLabel(selectedMl), price: selectedPrice })}
        onPress={() =>
          navigation.navigate('PlaceOrder', {
            productId: milkProduct.id,
            initialQuantityMl: selectedMl,
          })
        }
        style={styles.orderBtn}
      />

      {/* Bulk Milk Request Section */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => navigation.navigate('BulkMilkRequest')}
        style={[
          styles.bulkCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <View style={[styles.bulkIconBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <PackagePlus size={20} color={colors.primary} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bulkTitle, { color: colors.text }]}>{t('customer.requestBulkMilk')}</Text>
          <Text style={[styles.bulkSub, { color: colors.textSecondary }]}>
            {t('customer.requestBulkSub')}
          </Text>
        </View>
        <ArrowRight size={18} color={colors.primary} strokeWidth={2} />
      </TouchableOpacity>
    </Screen>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: Spacing.md,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingBlock: {
    marginBottom: Spacing.lg,
  },
  greetingText: {
    fontSize: 13,
    fontWeight: '500',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  addressText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  redirectBadge: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBlock: {
    marginBottom: Spacing.xl,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    lineHeight: 34,
  },
  heroSubtitle: {
    fontSize: 15,
    marginTop: 6,
    lineHeight: 22,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontSize: 13,
    marginTop: 2,
  },
  rateBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  rateText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listContainer: {
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
    marginTop: Spacing.md,
  },
  variantRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  variantLeft: {
    flex: 1,
    paddingRight: Spacing.md,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '700',
  },
  variantDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  variantRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '700',
  },
  selectPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderWidth: 1,
    minWidth: 74,
    alignItems: 'center',
  },
  selectedInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  selectPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  selectPillTextActive: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  orderBtn: {
    marginTop: Spacing.lg,
  },
  bulkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  bulkIconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  bulkSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
});
