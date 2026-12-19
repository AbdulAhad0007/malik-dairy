import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { LeafletMap, MapMarker } from '../../components/map/LeafletMap';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { formatDistance, formatEta } from '../../services/routing';
import { DeliveryAssignment, DeliveryPartner, Order } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const AdminLiveMapScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [assignments, setAssignments] = useState<DeliveryAssignment[]>([]);
  const [unassignedOrders, setUnassignedOrders] = useState<Order[]>([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadMapData = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setRefreshing(true);
    try {
      const [{ data: pRows }, { data: aRows }, { data: uRows }] = await Promise.all([
        supabase.from('delivery_partners').select('*, profile:profiles(full_name, mobile_number)'),
        supabase
          .from('delivery_assignments')
          .select('*, order:orders(id, order_number, address_snapshot, order_status)')
          .in('status', ['assigned', 'accepted', 'picked_up', 'out_for_delivery']),
        supabase
          .from('orders')
          .select('id, order_number, address_snapshot, order_status')
          .eq('delivery_method', 'home_delivery')
          .in('order_status', ['pending', 'confirmed', 'preparing']),
      ]);

      setPartners((pRows as DeliveryPartner[]) ?? []);
      setAssignments((aRows as DeliveryAssignment[]) ?? []);
      setUnassignedOrders((uRows as Order[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMapData();
    if (!isSupabaseConfigured) return;
    const ch = supabase
      .channel('admin-live-map-rt')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'delivery_partners' }, () => loadMapData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_assignments' }, () => loadMapData())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [loadMapData]);

  const markers: MapMarker[] = [];
  for (const p of partners) {
    if (p.current_latitude != null && p.current_longitude != null) {
      markers.push({
        id: `partner:${p.id}`,
        latitude: p.current_latitude,
        longitude: p.current_longitude,
        title: p.profile?.full_name ?? 'Partner',
        subtitle: p.is_on_duty ? 'On Duty' : 'Off Duty',
        type: 'partner',
      });
    }
  }
  for (const a of assignments) {
    const lat = a.order?.address_snapshot?.latitude;
    const lng = a.order?.address_snapshot?.longitude;
    if (lat != null && lng != null) {
      markers.push({
        id: `dest:${a.order_id}`,
        latitude: lat,
        longitude: lng,
        title: a.order?.order_number ?? 'Order',
        subtitle: t(`statuses.${a.status}`),
        type: 'destination',
      });
    }
  }
  for (const u of unassignedOrders) {
    const lat = u.address_snapshot?.latitude;
    const lng = u.address_snapshot?.longitude;
    if (lat != null && lng != null) {
      markers.push({
        id: `unassigned:${u.id}`,
        latitude: lat,
        longitude: lng,
        title: `${u.order_number} (Unassigned)`,
        type: 'unassigned',
      });
    }
  }

  const center = markers[0]
    ? { latitude: markers[0].latitude, longitude: markers[0].longitude }
    : { latitude: 28.6139, longitude: 77.209 };

  const selectedPartner = partners.find((p) => p.id === selectedPartnerId);
  const selectedPartnerAssignments = assignments.filter((a) => a.partner_id === selectedPartnerId);

  return (
    <Screen refreshing={refreshing} onRefresh={loadMapData}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('admin.liveDeliveryMap')}</Text>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <LeafletMap
          center={center}
          markers={markers}
          height={320}
          onMarkerPress={(id) => {
            if (id.startsWith('partner:')) {
              setSelectedPartnerId(id.replace('partner:', ''));
            }
          }}
        />
      </Card>

      {selectedPartner && (
        <Card style={{ borderColor: colors.primary }}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>
            {selectedPartner.profile?.full_name} ({selectedPartner.profile?.mobile_number})
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {t('partner.lastGpsUpdate')}:{' '}
            {selectedPartner.last_location_at
              ? new Date(selectedPartner.last_location_at).toLocaleTimeString()
              : 'No GPS update yet'}
          </Text>
          {selectedPartnerAssignments.map((a) => (
            <View key={a.id} style={styles.assignRow}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{a.order?.order_number}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {formatDistance(a.estimated_distance_m ?? a.straight_line_distance_m)} •{' '}
                {formatEta(a.estimated_eta_seconds)}
              </Text>
              <Badge label={t(`statuses.${a.status}`)} tone={getStatusTone(a.status)} />
            </View>
          ))}
        </Card>
      )}

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Active Partners ({partners.filter((p) => p.is_on_duty).length}) • Unassigned Orders ({unassignedOrders.length})
        </Text>
        {partners.map((p) => {
          const isStale =
            !p.last_location_at || Date.now() - new Date(p.last_location_at).getTime() > 5 * 60 * 1000;
          return (
            <View key={p.id} style={styles.partnerRow}>
              <View>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{p.profile?.full_name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {p.last_location_at ? new Date(p.last_location_at).toLocaleTimeString() : 'No GPS'}
                </Text>
              </View>
              <Badge
                label={p.is_on_duty ? (isStale ? 'GPS Stale' : 'Live') : 'Off Duty'}
                tone={p.is_on_duty ? (isStale ? 'warning' : 'success') : 'neutral'}
              />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  assignRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  partnerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
});
