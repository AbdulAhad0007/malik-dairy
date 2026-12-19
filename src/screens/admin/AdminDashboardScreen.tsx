import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import {
  ChevronRight,
  IndianRupee,
  MapPin,
  PackagePlus,
  ShoppingBag,
  Truck,
} from 'lucide-react-native';
import { Screen } from '../../components/ui/Screen';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { ConfigBanner } from '../../components/ui/ConfigBanner';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import {
  MOCK_BULK_REQUESTS,
  MOCK_INVENTORY,
  MOCK_ORDERS,
  MOCK_PARTNERS,
} from '../../data/mockData';
import { Radius, Spacing } from '../../theme/tokens';

type DateRangeKey = 'today' | 'yesterday' | '7d' | '30d';

export const AdminDashboardScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const [range, setRange] = useState<DateRangeKey>('today');
  const [refreshing, setRefreshing] = useState(false);

  const [stats, setStats] = useState({
    totalOrders: 0,
    milkSoldLitres: 0,
    revenue: 0,
    paidAmount: 0,
    pendingAmount: 0,
    homeDelivery: 0,
    selfPickup: 0,
    activePartners: 0,
    completedDeliveries: 0,
    unassignedOrders: 0,
    remainingInventoryLitres: 0,
    pendingBulkRequests: 0,
  });

  const loadStats = useCallback(async () => {
    if (!isSupabaseConfigured) {
      const milkMl = MOCK_ORDERS.reduce(
        (sum, o) => sum + (o.order_items ?? []).reduce((s, i) => s + i.quantity_ml, 0),
        0
      );
      const revenue = MOCK_ORDERS.reduce((sum, o) => sum + Number(o.total_amount), 0);
      const paid = MOCK_ORDERS.filter((o) => o.payment_status === 'paid').reduce(
        (sum, o) => sum + Number(o.total_amount),
        0
      );
      const pending = MOCK_ORDERS.filter((o) => o.payment_status === 'pending').reduce(
        (sum, o) => sum + Number(o.total_amount),
        0
      );
      const remainingMl = MOCK_INVENTORY.reduce((sum, i) => sum + i.remaining_ml, 0);
      setStats({
        totalOrders: MOCK_ORDERS.length,
        milkSoldLitres: Number((milkMl / 1000).toFixed(2)),
        revenue,
        paidAmount: paid,
        pendingAmount: pending,
        homeDelivery: MOCK_ORDERS.filter((o) => o.delivery_method === 'home_delivery').length,
        selfPickup: MOCK_ORDERS.filter((o) => o.delivery_method === 'self_pickup').length,
        activePartners: MOCK_PARTNERS.filter((p) => p.is_on_duty).length,
        completedDeliveries: MOCK_ORDERS.filter((o) => o.order_status === 'delivered').length,
        unassignedOrders: MOCK_ORDERS.filter(
          (o) => o.delivery_method === 'home_delivery' && ['pending', 'confirmed'].includes(o.order_status)
        ).length,
        remainingInventoryLitres: Number((remainingMl / 1000).toFixed(2)),
        pendingBulkRequests: MOCK_BULK_REQUESTS.filter((r) => r.status === 'pending').length,
      });
      return;
    }

    setRefreshing(true);
    try {
      const now = new Date();
      const startDate = new Date(now);
      if (range === 'yesterday') startDate.setDate(now.getDate() - 1);
      else if (range === '7d') startDate.setDate(now.getDate() - 7);
      else if (range === '30d') startDate.setDate(now.getDate() - 30);

      const startIso = startDate.toISOString().slice(0, 10);
      const todayIso = now.toISOString().slice(0, 10);

      const [{ data: orders }, { data: partners }, { data: invRows }, { data: bulkRows }] =
        await Promise.all([
          supabase
            .from('orders')
            .select('id, total_amount, payment_status, order_status, delivery_method, order_items(quantity_ml)')
            .gte('scheduled_date', startIso),
          supabase.from('delivery_partners').select('id, is_on_duty'),
          supabase.from('inventory').select('remaining_ml').eq('stock_date', todayIso),
          supabase.from('bulk_milk_requests').select('id, status').eq('status', 'pending'),
        ]);

      const orderList = orders ?? [];
      let milkMl = 0;
      let revenue = 0;
      let paid = 0;
      let pending = 0;
      let home = 0;
      let pickup = 0;
      let completed = 0;
      let unassigned = 0;

      for (const o of orderList as any[]) {
        if (o.order_status === 'cancelled') continue;
        const amt = Number(o.total_amount ?? 0);
        revenue += amt;
        if (o.payment_status === 'paid') paid += amt;
        else if (o.payment_status === 'pending') pending += amt;
        if (o.delivery_method === 'home_delivery') home++;
        else pickup++;
        if (o.order_status === 'delivered') completed++;
        if (o.delivery_method === 'home_delivery' && ['pending', 'confirmed', 'preparing'].includes(o.order_status)) {
          unassigned++;
        }
        for (const item of o.order_items ?? []) {
          milkMl += Number(item.quantity_ml ?? 0);
        }
      }

      const activePartners = (partners ?? []).filter((p: any) => p.is_on_duty).length;
      const remainingMl = (invRows ?? []).reduce((sum: number, r: any) => sum + Number(r.remaining_ml ?? 0), 0);

      setStats({
        totalOrders: orderList.length,
        milkSoldLitres: Number((milkMl / 1000).toFixed(2)),
        revenue,
        paidAmount: paid,
        pendingAmount: pending,
        homeDelivery: home,
        selfPickup: pickup,
        activePartners,
        completedDeliveries: completed,
        unassignedOrders: unassigned,
        remainingInventoryLitres: Number((remainingMl / 1000).toFixed(2)),
        pendingBulkRequests: (bulkRows ?? []).length,
      });
    } finally {
      setRefreshing(false);
    }
  }, [range]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const metrics = [
    { label: t('admin.todayOrders'), value: String(stats.totalOrders) },
    { label: t('admin.paidAmount'), value: `₹${stats.paidAmount.toFixed(0)}` },
    { label: t('admin.pendingAmount'), value: `₹${stats.pendingAmount.toFixed(0)}` },
    { label: t('admin.activePartners'), value: String(stats.activePartners) },
    { label: t('admin.homeDeliveryCount'), value: String(stats.homeDelivery) },
    { label: t('admin.selfPickupCount'), value: String(stats.selfPickup) },
    { label: t('admin.unassignedOrders'), value: String(stats.unassignedOrders) },
    { label: t('admin.currentInventory'), value: `${stats.remainingInventoryLitres} L` },
  ];

  const quickActions = [
    {
      label: t('customer.requestBulkMilk'),
      sub: `${stats.pendingBulkRequests} ${t('statuses.pending')}`,
      icon: <PackagePlus size={18} color={colors.primary} strokeWidth={1.8} />,
      onPress: () => navigation.navigate('AdminBulkRequests'),
    },
    {
      label: t('tabs.orders'),
      sub: `${stats.unassignedOrders} ${t('admin.unassignedOrders')}`,
      icon: <ShoppingBag size={18} color={colors.primary} strokeWidth={1.8} />,
      onPress: () => navigation.navigate('AdminOrders'),
    },
    {
      label: t('admin.productsPricing'),
      sub: t('admin.updatePrice'),
      icon: <IndianRupee size={18} color={colors.primary} strokeWidth={1.8} />,
      onPress: () => navigation.navigate('AdminInventoryProducts'),
    },
    {
      label: t('admin.liveDeliveryMap'),
      sub: `${stats.activePartners} ${t('admin.activePartners')}`,
      icon: <Truck size={18} color={colors.primary} strokeWidth={1.8} />,
      onPress: () => navigation.navigate('AdminLiveMap'),
    },
  ];

  return (
    <Screen refreshing={refreshing} onRefresh={loadStats}>
      <ConfigBanner />

      {/* Top Brand Header */}
      <View style={styles.headerRow}>
        <BrandLogo size="sm" variant="horizontal" showTagline={false} />
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('AdminLiveMap')}
          style={[styles.livePill, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <MapPin size={14} color={colors.primary} />
          <Text style={[styles.livePillText, { color: colors.text }]}>Live Map</Text>
        </TouchableOpacity>
      </View>

      {/* Date Range Switcher */}
      <View style={styles.filterRow}>
        {(['today', 'yesterday', '7d', '30d'] as DateRangeKey[]).map((key) => {
          const active = range === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setRange(key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={[styles.filterText, { color: active ? '#FFFFFF' : colors.textSecondary }]}>
                {key.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Executive Summary Banner */}
      <View style={[styles.heroCard, { backgroundColor: colors.text }]}>
        <View style={styles.heroCol}>
          <Text style={styles.heroLabel}>{t('admin.todayRevenue')}</Text>
          <Text style={styles.heroValue}>₹{stats.revenue.toFixed(0)}</Text>
        </View>
        <View style={styles.heroDivider} />
        <View style={styles.heroCol}>
          <Text style={styles.heroLabel}>{t('admin.milkSold')}</Text>
          <Text style={styles.heroValue}>{stats.milkSoldLitres} L</Text>
        </View>
      </View>

      {/* Clean Compact Metrics Grid */}
      <View style={[styles.metricsGrid, { borderColor: colors.border }]}>
        {metrics.map((m, idx) => (
          <View
            key={m.label}
            style={[
              styles.metricCell,
              {
                borderRightColor: colors.border,
                borderRightWidth: idx % 2 === 0 ? 1 : 0,
                borderBottomColor: colors.border,
                borderBottomWidth: idx < metrics.length - 2 ? 1 : 0,
              },
            ]}
          >
            <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{m.label}</Text>
            <Text style={[styles.metricVal, { color: colors.text }]}>{m.value}</Text>
          </View>
        ))}
      </View>

      {/* Quick Actions */}
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('customer.quickActions')}</Text>
      <View style={[styles.actionGroup, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        {quickActions.map((act, idx) => (
          <TouchableOpacity
            key={act.label}
            activeOpacity={0.7}
            onPress={act.onPress}
            style={[
              styles.actionRow,
              idx < quickActions.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
            ]}
          >
            <View style={[styles.actionIconBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              {act.icon}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionTitle, { color: colors.text }]}>{act.label}</Text>
              <Text style={[styles.actionSub, { color: colors.textSecondary }]}>{act.sub}</Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  livePillText: { fontSize: 12, fontWeight: '600' },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: Spacing.lg },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  filterText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    paddingVertical: 20,
    paddingHorizontal: 18,
    marginBottom: Spacing.lg,
  },
  heroCol: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 38, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroLabel: {
    color: '#B5C4BC',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  heroValue: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
    marginBottom: Spacing.xl,
  },
  metricCell: {
    width: '50%',
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },
  metricLabel: { fontSize: 12, fontWeight: '500' },
  metricVal: { fontSize: 19, fontWeight: '700', marginTop: 3 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  actionGroup: {
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  actionIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { fontSize: 15, fontWeight: '600' },
  actionSub: { fontSize: 12, marginTop: 1 },
});
