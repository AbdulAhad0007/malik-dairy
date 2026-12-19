import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRoute } from '@react-navigation/native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { LeafletMap, MapMarker } from '../../components/map/LeafletMap';
import { OrderTimeline } from '../../components/ui/OrderTimeline';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { calculateRouteAndEta, formatDistance, formatEta, LatLng, RouteEtaResult } from '../../services/routing';
import { DeliveryAssignment, Order } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const CustomerLiveTrackingScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const route = useRoute<any>();
  const orderId: string = route.params?.orderId;

  const [order, setOrder] = useState<Order | null>(null);
  const [assignment, setAssignment] = useState<DeliveryAssignment | null>(null);
  const [routeInfo, setRouteInfo] = useState<RouteEtaResult | null>(null);

  const loadTracking = useCallback(async () => {
    if (!orderId) return;
    const { data: ord } = await supabase.from('orders').select('*, order_items(*)').eq('id', orderId).single();
    if (ord) setOrder(ord as Order);

    const { data: assign } = await supabase
      .from('delivery_assignments')
      .select('*, partner:delivery_partners(*, profile:profiles(full_name, mobile_number))')
      .eq('order_id', orderId)
      .in('status', ['assigned', 'accepted', 'picked_up', 'out_for_delivery', 'delivered'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (assign) {
      const typedAssign = assign as DeliveryAssignment;
      setAssignment(typedAssign);

      const destLat = (ord as Order)?.address_snapshot?.latitude;
      const destLng = (ord as Order)?.address_snapshot?.longitude;
      const pLat = typedAssign.partner?.current_latitude;
      const pLng = typedAssign.partner?.current_longitude;

      // Only compute live route & expose partner GPS once picked_up or out_for_delivery
      if (
        ['picked_up', 'out_for_delivery'].includes(typedAssign.status) &&
        pLat != null &&
        pLng != null &&
        destLat != null &&
        destLng != null
      ) {
        const res = await calculateRouteAndEta(
          { latitude: pLat, longitude: pLng },
          { latitude: destLat, longitude: destLng }
        );
        setRouteInfo(res);
      }
    }
  }, [orderId]);

  useEffect(() => {
    loadTracking();
    if (!orderId) return;

    const channel = supabase
      .channel(`track-order-${orderId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, () =>
        loadTracking()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_assignments', filter: `order_id=eq.${orderId}` },
        () => loadTracking()
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'delivery_partners' }, () => loadTracking())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadTracking, orderId]);

  const isLiveGpsVisible =
    assignment &&
    ['picked_up', 'out_for_delivery'].includes(assignment.status) &&
    assignment.partner?.current_latitude != null &&
    assignment.partner?.current_longitude != null;

  const destLat = order?.address_snapshot?.latitude;
  const destLng = order?.address_snapshot?.longitude;

  const markers: MapMarker[] = [];
  if (isLiveGpsVisible && assignment?.partner) {
    markers.push({
      id: 'partner',
      latitude: assignment.partner.current_latitude!,
      longitude: assignment.partner.current_longitude!,
      title: assignment.partner.profile?.full_name ?? 'Delivery Partner',
      subtitle: t(`statuses.${assignment.status}`),
      type: 'partner',
    });
  }
  if (destLat != null && destLng != null) {
    markers.push({
      id: 'dest',
      latitude: destLat,
      longitude: destLng,
      title: 'Delivery Destination',
      type: 'destination',
    });
  }

  const center: LatLng = markers[0]
    ? { latitude: markers[0].latitude, longitude: markers[0].longitude }
    : { latitude: 28.6139, longitude: 77.209 };

  return (
    <Screen>
      {order && (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={[styles.title, { color: colors.text }]}>{order.order_number}</Text>
            <Badge label={t(`statuses.${order.order_status}`)} tone={getStatusTone(order.order_status)} />
          </View>
          <OrderTimeline status={order.order_status} deliveryMethod={order.delivery_method} />
        </Card>
      )}

      {isLiveGpsVisible && markers.length > 0 ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <LeafletMap
            center={center}
            markers={markers}
            routePolyline={routeInfo?.routeCoordinates ?? []}
            height={300}
          />
        </Card>
      ) : (
        <Card>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
            Live delivery partner location will appear once the partner picks up your milk order from Malik Dairy.
          </Text>
        </Card>
      )}

      {assignment && (
        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {assignment.partner?.profile?.full_name ?? 'Delivery Partner'}
          </Text>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textSecondary }}>{t('partner.straightDistance')}</Text>
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {formatDistance(routeInfo?.straightLineMeters ?? assignment.straight_line_distance_m)}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textSecondary }}>{t('partner.roadDistance')}</Text>
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {formatDistance(routeInfo?.roadDistanceMeters ?? assignment.estimated_distance_m)}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textSecondary }}>{t('partner.eta')}</Text>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>
              {formatEta(routeInfo?.etaSeconds ?? assignment.estimated_eta_seconds, routeInfo?.etaRangeSeconds)}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textSecondary }}>{t('partner.lastGpsUpdate')}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>
              {assignment.partner?.last_location_at
                ? new Date(assignment.partner.last_location_at).toLocaleTimeString()
                : '—'}
            </Text>
          </View>
        </Card>
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.sm },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
});
