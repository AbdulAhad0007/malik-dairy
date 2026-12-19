import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_BULK_REQUESTS } from '../../data/mockData';
import { DeliveryMethod } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

export const BulkMilkRequestScreen: React.FC = () => {
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const profile = useAuthStore((s) => s.profile);

  const [customerName, setCustomerName] = useState(profile?.full_name ?? '');
  const [mobile, setMobile] = useState(profile?.mobile_number?.replace('+91', '') ?? '');
  const [quantityLitres, setQuantityLitres] = useState('');
  const [requiredDate, setRequiredDate] = useState(new Date().toISOString().slice(0, 10));
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('home_delivery');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const qty = Number(quantityLitres);
    if (!customerName.trim() || !mobile.trim() || Number.isNaN(qty) || qty <= 0) {
      Alert.alert('Malik Dairy', 'Please enter a valid name, mobile number, and quantity in litres.');
      return;
    }
    if (deliveryMethod === 'home_delivery' && !address.trim()) {
      Alert.alert('Malik Dairy', 'Please enter a delivery address for home delivery.');
      return;
    }

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured) {
        const reqNumber = `BLK-${2000 + MOCK_BULK_REQUESTS.length + 1}`;
        MOCK_BULK_REQUESTS.unshift({
          id: `blk-${Date.now()}`,
          request_number: reqNumber,
          customer_id: profile?.id ?? 'local-unconfigured-user',
          customer_name: customerName.trim(),
          mobile_number: mobile.startsWith('+91') ? mobile : `+91${mobile}`,
          quantity_litres: qty,
          required_date: requiredDate,
          delivery_method: deliveryMethod,
          delivery_address: deliveryMethod === 'home_delivery' ? address.trim() : null,
          notes: notes.trim() || null,
          custom_price_per_litre: null,
          quoted_total_amount: null,
          status: 'pending',
          admin_notes: null,
          converted_order_id: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        Alert.alert(
          'Request Sent',
          `Your bulk milk request (${reqNumber}) for ${qty} Litres has been sent to Malik Dairy for review.`,
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
        return;
      }

      const { data, error } = await supabase
        .from('bulk_milk_requests')
        .insert({
          customer_id: profile?.id,
          customer_name: customerName.trim(),
          mobile_number: mobile.startsWith('+91') ? mobile : `+91${mobile}`,
          quantity_litres: qty,
          required_date: requiredDate,
          delivery_method: deliveryMethod,
          delivery_address: deliveryMethod === 'home_delivery' ? address.trim() : null,
          notes: notes.trim() || null,
          status: 'pending',
        })
        .select('request_number')
        .single();

      if (error) {
        Alert.alert('Malik Dairy', error.message);
        return;
      }

      Alert.alert(
        'Request Sent',
        `Your bulk milk request (${data.request_number}) has been submitted. Our team will review and confirm shortly.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>Request Bulk Milk</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Need milk for events, functions, or wholesale? Submit your requirement and our team will review it with a custom quotation.
      </Text>

      <Card>
        <Input label="Customer Name" value={customerName} onChangeText={setCustomerName} />
        <Input
          label="Mobile Number"
          keyboardType="phone-pad"
          maxLength={13}
          value={mobile}
          onChangeText={setMobile}
        />
        <Input
          label="Required Quantity (Litres)"
          placeholder="e.g. 25"
          keyboardType="numeric"
          value={quantityLitres}
          onChangeText={setQuantityLitres}
        />
        <Input
          label="Required Date (YYYY-MM-DD)"
          placeholder="2026-12-20"
          value={requiredDate}
          onChangeText={setRequiredDate}
        />

        <Text style={[styles.label, { color: colors.text }]}>Delivery Preference</Text>
        <View style={styles.toggleRow}>
          {(['home_delivery', 'self_pickup'] as DeliveryMethod[]).map((method) => {
            const active = deliveryMethod === method;
            return (
              <TouchableOpacity
                key={method}
                onPress={() => setDeliveryMethod(method)}
                style={[
                  styles.toggleChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '600', fontSize: 13 }}>
                  {method === 'home_delivery' ? 'Home Delivery' : 'Self Pickup'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {deliveryMethod === 'home_delivery' && (
          <Input
            label="Delivery Address"
            placeholder="Full house/venue address"
            value={address}
            onChangeText={setAddress}
            multiline
          />
        )}

        <Input
          label="Special Instructions (Optional)"
          placeholder="Timing, containers, event details..."
          value={notes}
          onChangeText={setNotes}
          multiline
        />

        <Button title="Send Request" onPress={handleSubmit} loading={submitting} />
      </Card>
    </Screen>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 4, marginBottom: Spacing.lg },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  toggleRow: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  toggleChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
  },
});
