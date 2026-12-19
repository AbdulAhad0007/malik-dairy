import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_PAYMENTS } from '../../data/mockData';
import { launchCashfreeCheckout } from '../../services/payments';
import { Payment } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const CustomerPaymentsScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadPayments = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setPayments(MOCK_PAYMENTS);
      return;
    }
    if (!profile?.id) return;
    setRefreshing(true);
    try {
      const { data } = await supabase
        .from('payments')
        .select('*, order:orders(order_number, delivery_method, order_status)')
        .eq('customer_id', profile.id)
        .order('created_at', { ascending: false });
      setPayments((data as Payment[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const outstandingDues = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'pending' && p.order?.order_status !== 'cancelled')
        .reduce((acc, p) => acc + Number(p.amount), 0),
    [payments]
  );

  const handlePayNow = async (orderId: string) => {
    await launchCashfreeCheckout(orderId, {
      onVerify: () => {
        Alert.alert(t('brand.name'), 'Payment submitted. Verifying with Cashfree...');
        loadPayments();
      },
      onError: (msg) => Alert.alert(t('brand.name'), msg),
    });
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadPayments}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.payments')}</Text>

      <Card style={{ backgroundColor: outstandingDues > 0 ? colors.warningSoft : colors.successSoft }}>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{t('customer.outstandingDues')}</Text>
        <Text style={[styles.duesAmount, { color: colors.text }]}>₹{outstandingDues.toFixed(2)}</Text>
      </Card>

      {payments.map((p) => (
        <Card key={p.id}>
          <View style={styles.rowBetween}>
            <Text style={[styles.orderNum, { color: colors.text }]}>
              {p.order?.order_number ?? p.order_id.slice(0, 8)}
            </Text>
            <Badge label={t(`statuses.${p.status}`)} tone={getStatusTone(p.status)} />
          </View>
          <View style={[styles.rowBetween, { marginTop: 6 }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {p.gateway.toUpperCase()} {p.payment_mode ? `(${p.payment_mode})` : ''}
            </Text>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>₹{Number(p.amount).toFixed(2)}</Text>
          </View>
          {p.gateway_payment_id && (
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
              TXN: {p.gateway_payment_id}
            </Text>
          )}
          {p.status === 'pending' && p.gateway === 'cashfree' && p.order?.order_status !== 'cancelled' && (
            <Button
              title={t('customer.payNow')}
              onPress={() => handlePayNow(p.order_id)}
              style={{ marginTop: Spacing.sm }}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  duesAmount: { fontSize: 26, fontWeight: '800', marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 15, fontWeight: '700' },
});
