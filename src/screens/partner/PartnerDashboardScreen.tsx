import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import {
  startDeliveryLocationTracking,
  stopDeliveryLocationTracking,
} from '../../services/locationTracker';
import { DeliveryAssignment, DeliveryPartner } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const PartnerDashboardScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { profile, signOut } = useAuthStore();

  const [partner, setPartner] = useState<DeliveryPartner | null>(null);
  const [assignments, setAssignments] = useState<DeliveryAssignment[]>([]);
  const [gpsActive, setGpsActive] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured || !profile?.id) return;
    setRefreshing(true);
    try {
      const { data: partnerRow } = await supabase
        .from('delivery_partners')
        .select('*')
        .eq('user_id', profile.id)
        .maybeSingle();

      if (partnerRow) {
        setPartner(partnerRow as DeliveryPartner);
        const { data: assignRows } = await supabase
          .from('delivery_assignments')
          .select('*, order:orders(*, order_items(*), customer:profiles!orders_customer_id_fkey(full_name, mobile_number))')
          .eq('partner_id', partnerRow.id)
          .in('status', ['assigned', 'accepted', 'picked_up', 'out_for_delivery'])
          .order('route_sequence', { ascending: true });

        setAssignments((assignRows as DeliveryAssignment[]) ?? []);
      }
    } finally {
      setRefreshing(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadData();
    if (!isSupabaseConfigured || !partner?.id) return;
    const ch = supabase
      .channel(`partner-assign-${partner.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_assignments', filter: `partner_id=eq.${partner.id}` },
        () => loadData()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [loadData, partner?.id]);

  const toggleDuty = async (val: boolean) => {
    if (!partner) return;
    await supabase.from('delivery_partners').update({ is_on_duty: val }).eq('id', partner.id);
    setPartner({ ...partner, is_on_duty: val });
    if (!val) {
      await stopDeliveryLocationTracking();
      setGpsActive(false);
    }
  };

  const handleAssignmentAction = async (
    assignment: DeliveryAssignment,
    nextStatus: 'accepted' | 'picked_up' | 'out_for_delivery' | 'delivered'
  ) => {
    if (!partner) return;

    if (nextStatus === 'out_for_delivery') {
      const gpsRes = await startDeliveryLocationTracking(partner.id, assignment.id);
      if (!gpsRes.started) {
        Alert.alert(t('brand.name'), gpsRes.error ?? t('partner.gpsDisabled'));
        return;
      }
      setGpsActive(true);
    }

    await supabase.from('delivery_assignments').update({ status: nextStatus }).eq('id', assignment.id);
    await supabase.rpc('update_order_status_tx', {
      p_order_id: assignment.order_id,
      p_new_status: nextStatus === 'accepted' ? 'assigned' : nextStatus,
    });

    if (nextStatus === 'delivered') {
      const remainingActive = assignments.filter((a) => a.id !== assignment.id);
      if (remainingActive.length === 0) {
        await stopDeliveryLocationTracking();
        setGpsActive(false);
      }
    }

    loadData();
  };

  const handleCollectCash = async (orderId: string) => {
    const { error } = await supabase.rpc('confirm_cash_collection_tx', {
      p_order_id: orderId,
      p_notes: 'Collected by Delivery Partner',
    });
    if (error) Alert.alert(t('brand.name'), error.message);
    else {
      Alert.alert(t('brand.name'), 'Cash collection recorded.');
      loadData();
    }
  };

  const openNavigation = (lat?: number | null, lng?: number | null) => {
    if (lat == null || lng == null) {
      Alert.alert(t('brand.name'), 'Destination GPS coordinates are not available for this address.');
      return;
    }
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadData}>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.heading, { color: colors.text }]}>{profile?.full_name ?? 'Delivery Partner'}</Text>
          <Text style={{ color: gpsActive ? colors.success : colors.textMuted, fontSize: 12, fontWeight: '600' }}>
            {gpsActive ? t('partner.gpsActive') : t('partner.assignedDeliveries')}
          </Text>
        </View>
        <View style={styles.dutyRow}>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
            {partner?.is_on_duty ? t('partner.onDuty') : t('partner.offDuty')}
          </Text>
          <Switch value={Boolean(partner?.is_on_duty)} onValueChange={toggleDuty} />
        </View>
      </View>

      {assignments.length === 0 ? (
        <Card>
          <Text style={{ color: colors.textSecondary }}>No active delivery assignments right now.</Text>
        </Card>
      ) : (
        assignments.map((a) => {
          const ord = a.order;
          const addr = ord?.address_snapshot;
          return (
            <Card key={a.id}>
              <View style={styles.rowBetween}>
                <Text style={[styles.orderNum, { color: colors.text }]}>
                  #{a.route_sequence} • {ord?.order_number}
                </Text>
                <Badge label={t(`statuses.${a.status}`)} tone={getStatusTone(a.status)} />
              </View>

              <Text style={{ color: colors.text, fontWeight: '600', marginTop: 6 }}>
                {ord?.customer?.full_name} ({ord?.customer?.mobile_number})
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>
                {addr?.house_number}, {addr?.street}, {addr?.area_locality} - {addr?.pincode}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>
                {ord?.order_items?.[0]?.product_name_snapshot} • {ord?.order_items?.[0]?.quantity_label} • ₹
                {ord?.total_amount} ({ord?.payment_method?.toUpperCase()} - {t(`statuses.${ord?.payment_status}`)})
              </Text>

              <View style={styles.actions}>
                {a.status === 'assigned' && (
                  <Button
                    title={t('partner.acceptAssignment')}
                    onPress={() => handleAssignmentAction(a, 'accepted')}
                    style={styles.btn}
                  />
                )}
                {a.status === 'accepted' && (
                  <Button
                    title={t('partner.markPickedUp')}
                    onPress={() => handleAssignmentAction(a, 'picked_up')}
                    style={styles.btn}
                  />
                )}
                {a.status === 'picked_up' && (
                  <Button
                    title={t('partner.startDelivery')}
                    onPress={() => handleAssignmentAction(a, 'out_for_delivery')}
                    style={styles.btn}
                  />
                )}
                {a.status === 'out_for_delivery' && (
                  <Button
                    title={t('partner.markDelivered')}
                    onPress={() => handleAssignmentAction(a, 'delivered')}
                    style={styles.btn}
                  />
                )}
                {ord?.payment_method === 'cash' && ord?.payment_status === 'pending' && (
                  <Button
                    title={t('partner.collectCash')}
                    variant="outline"
                    onPress={() => handleCollectCash(ord.id)}
                    style={styles.btn}
                  />
                )}
                <Button
                  title={t('partner.navigate')}
                  variant="secondary"
                  onPress={() => openNavigation(addr?.latitude, addr?.longitude)}
                  style={styles.btn}
                />
              </View>
            </Card>
          );
        })
      )}

      <Button
        title={t('auth.logout')}
        variant="danger"
        onPress={async () => {
          await stopDeliveryLocationTracking();
          await signOut();
        }}
        style={{ marginTop: Spacing.md }}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  heading: { fontSize: 19, fontWeight: '700' },
  dutyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 16, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: Spacing.md },
  btn: { flexGrow: 1, minHeight: 40, paddingVertical: 8 },
});
