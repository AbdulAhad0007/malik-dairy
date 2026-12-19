import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { OrderTimeline } from '../../components/ui/OrderTimeline';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_ORDERS } from '../../data/mockData';
import { Order } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const CustomerOrdersScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const profile = useAuthStore((s) => s.profile);
  const [orders, setOrders] = useState<Order[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setOrders(MOCK_ORDERS);
      return;
    }
    if (!profile?.id) return;
    setRefreshing(true);
    try {
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('customer_id', profile.id)
        .order('created_at', { ascending: false });
      setOrders((data as Order[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadOrders();
    if (!isSupabaseConfigured || !profile?.id) return;

    const channel = supabase
      .channel(`customer-orders-${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `customer_id=eq.${profile.id}` },
        () => loadOrders()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadOrders, profile?.id]);

  const handleCancel = (orderId: string) => {
    Alert.alert(t('customer.cancelOrder'), t('customer.cancelOrderConfirm'), [
      { text: t('common.no'), style: 'cancel' },
      {
        text: t('common.yes'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('update_order_status_tx', {
            p_order_id: orderId,
            p_new_status: 'cancelled',
            p_notes: 'Cancelled by customer',
          });
          if (error) Alert.alert(t('brand.name'), error.message);
          else loadOrders();
        },
      },
    ]);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadOrders}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.orders')}</Text>

      {orders.length === 0 ? (
        <Card>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('customer.noOrders')}</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 4 }}>{t('customer.noOrdersSub')}</Text>
        </Card>
      ) : (
        orders.map((order) => {
          const canTrack =
            order.delivery_method === 'home_delivery' &&
            ['assigned', 'picked_up', 'out_for_delivery'].includes(order.order_status);
          const canCancel = ['pending', 'confirmed'].includes(order.order_status);

          return (
            <Card key={order.id}>
              <View style={styles.rowBetween}>
                <Text style={[styles.orderNum, { color: colors.text }]}>{order.order_number}</Text>
                <Badge label={t(`statuses.${order.order_status}`)} tone={getStatusTone(order.order_status)} />
              </View>

              <Text style={[styles.itemText, { color: colors.textSecondary }]}>
                {order.order_items?.[0]?.product_name_snapshot} • {order.order_items?.[0]?.quantity_label}
              </Text>

              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {order.delivery_method === 'home_delivery'
                    ? t('customer.homeDelivery')
                    : t('customer.selfPickup')}
                </Text>
                <Text style={{ color: colors.text, fontWeight: '700' }}>
                  ₹{order.total_amount} ({t(`statuses.${order.payment_status}`)})
                </Text>
              </View>

              <OrderTimeline status={order.order_status} deliveryMethod={order.delivery_method} />

              <View style={styles.actions}>
                {canTrack && (
                  <Button
                    title={t('customer.trackDelivery')}
                    onPress={() => navigation.navigate('CustomerLiveTracking', { orderId: order.id })}
                    style={{ flex: 1 }}
                  />
                )}
                {canCancel && (
                  <Button
                    title={t('customer.cancelOrder')}
                    variant="outline"
                    onPress={() => handleCancel(order.id)}
                    style={{ flex: 1 }}
                  />
                )}
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 16, fontWeight: '700' },
  itemText: { fontSize: 14, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: Spacing.sm },
});
