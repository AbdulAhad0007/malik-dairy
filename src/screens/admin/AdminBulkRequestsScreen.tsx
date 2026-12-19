import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Badge, getStatusTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_BULK_REQUESTS } from '../../data/mockData';
import { BulkMilkRequest, BulkRequestStatus } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const AdminBulkRequestsScreen: React.FC = () => {
  const { colors } = useTheme();
  const [requests, setRequests] = useState<BulkMilkRequest[]>([]);
  const [quoteDrafts, setQuoteDrafts] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadRequests = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setRequests([...MOCK_BULK_REQUESTS]);
      return;
    }
    setRefreshing(true);
    try {
      const { data } = await supabase
        .from('bulk_milk_requests')
        .select('*')
        .order('created_at', { ascending: false });
      setRequests((data as BulkMilkRequest[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const updateRequestStatus = async (req: BulkMilkRequest, status: BulkRequestStatus, customRate?: number) => {
    const quotedTotal = customRate ? Number((customRate * req.quantity_litres).toFixed(2)) : req.quoted_total_amount;

    if (!isSupabaseConfigured) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === req.id
            ? {
                ...r,
                status,
                custom_price_per_litre: customRate ?? r.custom_price_per_litre,
                quoted_total_amount: quotedTotal,
              }
            : r
        )
      );
      Alert.alert('Updated', `${req.request_number} marked as ${status.replace(/_/g, ' ')}.`);
      return;
    }

    const { error } = await supabase
      .from('bulk_milk_requests')
      .update({
        status,
        custom_price_per_litre: customRate ?? req.custom_price_per_litre,
        quoted_total_amount: quotedTotal,
      })
      .eq('id', req.id);

    if (error) Alert.alert('Malik Dairy', error.message);
    else loadRequests();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadRequests}>
      <Text style={[styles.heading, { color: colors.text }]}>Bulk Milk Requests</Text>

      {requests.length === 0 ? (
        <Card>
          <Text style={{ color: colors.textSecondary }}>No bulk milk requests yet.</Text>
        </Card>
      ) : (
        requests.map((req) => (
          <Card key={req.id}>
            <View style={styles.rowBetween}>
              <Text style={[styles.reqNum, { color: colors.text }]}>{req.request_number}</Text>
              <Badge label={req.status.replace(/_/g, ' ').toUpperCase()} tone={getStatusTone(req.status)} />
            </View>

            <Text style={{ color: colors.text, fontWeight: '600', marginTop: 6 }}>
              {req.customer_name} • {req.mobile_number}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>
              {req.quantity_litres} Litres • Date: {req.required_date} •{' '}
              {req.delivery_method === 'home_delivery' ? 'Home Delivery' : 'Self Pickup'}
            </Text>
            {req.delivery_address && (
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                Address: {req.delivery_address}
              </Text>
            )}
            {req.notes && (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>Note: {req.notes}</Text>
            )}
            {req.quoted_total_amount != null && (
              <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 6 }}>
                Quoted: ₹{req.custom_price_per_litre}/L (Total: ₹{req.quoted_total_amount})
              </Text>
            )}

            {req.status === 'pending' && (
              <View style={{ marginTop: Spacing.md }}>
                <Input
                  label="Custom Rate (₹ / Litre)"
                  placeholder="e.g. 85"
                  keyboardType="numeric"
                  value={quoteDrafts[req.id] ?? ''}
                  onChangeText={(txt) => setQuoteDrafts((prev) => ({ ...prev, [req.id]: txt }))}
                />
                <View style={styles.actionRow}>
                  <Button
                    title="Send Quote"
                    onPress={() => {
                      const rate = Number(quoteDrafts[req.id]);
                      if (Number.isNaN(rate) || rate <= 0) {
                        Alert.alert('Malik Dairy', 'Enter a valid rate per litre.');
                        return;
                      }
                      updateRequestStatus(req, 'quotation_sent', rate);
                    }}
                    style={styles.btn}
                  />
                  <Button
                    title="Accept"
                    variant="outline"
                    onPress={() => updateRequestStatus(req, 'accepted')}
                    style={styles.btn}
                  />
                  <Button
                    title="Reject"
                    variant="danger"
                    onPress={() => updateRequestStatus(req, 'rejected')}
                    style={styles.btn}
                  />
                </View>
              </View>
            )}
          </Card>
        ))
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqNum: { fontSize: 16, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: { flexGrow: 1, minHeight: 40, paddingVertical: 8 },
});
