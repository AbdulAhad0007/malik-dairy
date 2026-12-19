import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_ORDERS, MOCK_PARTNERS } from '../../data/mockData';
import { DeliveryPartner, Order, OrderStatus } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

export const AdminOrdersScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setOrders(MOCK_ORDERS);
      setPartners(MOCK_PARTNERS);
      return;
    }
    setRefreshing(true);
    try {
      const [{ data: ordRows }, { data: partnerRows }] = await Promise.all([
        supabase
          .from('orders')
          .select('*, order_items(*), customer:profiles!orders_customer_id_fkey(id, full_name, mobile_number)')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('delivery_partners')
          .select('*, profile:profiles(full_name, mobile_number)')
          .eq('is_available', true),
      ]);
      setOrders((ordRows as Order[]) ?? []);
      setPartners((partnerRows as DeliveryPartner[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    if (!isSupabaseConfigured) return;
    const ch = supabase
      .channel('admin-orders-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadData())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [loadData]);

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    const { error } = await supabase.rpc('update_order_status_tx', {
      p_order_id: orderId,
      p_new_status: status,
    });
    if (error) Alert.alert(t('brand.name'), error.message);
    else loadData();
  };

  const verifyCash = async (orderId: string) => {
    const { error } = await supabase.rpc('confirm_cash_collection_tx', {
      p_order_id: orderId,
      p_notes: 'Verified by Admin',
    });
    if (error) Alert.alert(t('brand.name'), error.message);
    else loadData();
  };

  const assignPartner = (orderId: string) => {
    if (partners.length === 0) {
      Alert.alert(t('brand.name'), 'No available delivery partners found.');
      return;
    }
    Alert.alert(
      t('admin.assignPartner'),
      'Select a delivery partner:',
      [
        ...partners.slice(0, 5).map((p) => ({
          text: p.profile?.full_name ?? p.id.slice(0, 6),
          onPress: async () => {
            await supabase.from('delivery_assignments').insert({
              order_id: orderId,
              partner_id: p.id,
              status: 'assigned',
            });
            await updateStatus(orderId, 'assigned');
          },
        })),
        { text: t('common.cancel'), style: 'cancel' as const },
      ]
    );
  };

  const filtered = orders.filter((o) => {
    if (filter === 'all') return true;
    if (filter === 'unpaid') return o.payment_status === 'pending';
    if (filter === 'home_delivery' || filter === 'self_pickup') return o.delivery_method === filter;
    return o.order_status === filter;
  });

  return (
    <Screen refreshing={refreshing} onRefresh={loadData}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.orders')}</Text>

      <View style={styles.filterWrap}>
        {['all', 'pending', 'confirmed', 'assigned', 'out_for_delivery', 'unpaid', 'self_pickup'].map((f) => {
          const active = filter === f;
          return (
            <TouchableOpacity
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? colors.primaryText : colors.text, fontSize: 12, fontWeight: '600' }}>
                {f.replace(/_/g, ' ').toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filtered.map((o) => (
        <Card key={o.id}>
          <View style={styles.rowBetween}>
            <Text style={[styles.orderNum, { color: colors.text }]}>{o.order_number}</Text>
            <Badge label={t(`statuses.${o.order_status}`)} tone={getStatusTone(o.order_status)} />
          </View>

          <Text style={{ color: colors.text, fontWeight: '600', marginTop: 4 }}>
            {o.customer?.full_name} ({o.customer?.mobile_number})
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>
            {o.order_items?.[0]?.product_name_snapshot} • {o.order_items?.[0]?.quantity_label} • ₹{o.total_amount}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {o.delivery_method === 'home_delivery' ? t('customer.homeDelivery') : t('customer.selfPickup')} •{' '}
            {o.payment_method.toUpperCase()} ({t(`statuses.${o.payment_status}`)})
          </Text>

          <View style={styles.actionRow}>
            {o.order_status === 'pending' && (
              <Button title={t('common.confirm')} onPress={() => updateStatus(o.id, 'confirmed')} style={styles.btn} />
            )}
            {o.order_status === 'confirmed' && o.delivery_method === 'self_pickup' && (
              <Button
                title={t('admin.markReadyPickup')}
                onPress={() => updateStatus(o.id, 'ready_for_pickup')}
                style={styles.btn}
              />
            )}
            {o.order_status === 'ready_for_pickup' && (
              <Button
                title="Collected"
                onPress={() => updateStatus(o.id, 'delivered')}
                style={styles.btn}
              />
            )}
            {['confirmed', 'preparing'].includes(o.order_status) && o.delivery_method === 'home_delivery' && (
              <Button
                title={t('admin.assignPartner')}
                onPress={() => assignPartner(o.id)}
                style={styles.btn}
              />
            )}
            {o.payment_method === 'cash' && o.payment_status === 'pending' && (
              <Button
                title={t('admin.confirmCash')}
                variant="outline"
                onPress={() => verifyCash(o.id)}
                style={styles.btn}
              />
            )}
          </View>
        </Card>
      ))}
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  filterWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.md },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.full, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 16, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: Spacing.md },
  btn: { flexGrow: 1, minHeight: 40, paddingVertical: 8 },
});
