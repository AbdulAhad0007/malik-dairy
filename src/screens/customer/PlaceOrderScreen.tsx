import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_ADDRESSES, MOCK_PRODUCTS, MOCK_SLOTS } from '../../data/mockData';
import { launchCashfreeCheckout } from '../../services/payments';
import {
  DairyLocationSetting,
  DeliveryMethod,
  DeliverySlot,
  PaymentMethod,
  Product,
  UserAddress,
} from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

export const PlaceOrderScreen: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const profile = useAuthStore((s) => s.profile);
  const isHi = i18n.language === 'hi';

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>(route.params?.productId ?? '');
  const [quantityMl, setQuantityMl] = useState<number>(route.params?.initialQuantityMl ?? 1000);
  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('home_delivery');
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online');
  const [notes, setNotes] = useState('');
  const [dairyLocation, setDairyLocation] = useState<DairyLocationSetting | null>(null);
  const [deliveryPricing, setDeliveryPricing] = useState<{ default_charge: number; free_above: number }>({
    default_charge: 0,
    free_above: 0,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setProducts(MOCK_PRODUCTS);
      if (!selectedProductId && MOCK_PRODUCTS[0]) setSelectedProductId(MOCK_PRODUCTS[0].id);
      setSlots(MOCK_SLOTS);
      if (MOCK_SLOTS[0]) setSelectedSlotId(MOCK_SLOTS[0].id);
      setAddresses(MOCK_ADDRESSES);
      if (MOCK_ADDRESSES[0]) setSelectedAddressId(MOCK_ADDRESSES[0].id);
      return;
    }
    if (!profile?.id) return;
    (async () => {
      const [{ data: prods }, { data: slotRows }, { data: addrRows }, { data: settings }] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('delivery_slots').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('user_addresses').select('*').eq('user_id', profile.id).order('is_default', { ascending: false }),
        supabase.from('business_settings').select('key, value').in('key', ['dairy_location', 'delivery_pricing']),
      ]);

      const prodList = (prods as Product[]) ?? [];
      setProducts(prodList);
      if (!selectedProductId && prodList[0]) {
        setSelectedProductId(prodList[0].id);
      }

      const slotList = (slotRows as DeliverySlot[]) ?? [];
      setSlots(slotList);
      if (slotList[0]) setSelectedSlotId(slotList[0].id);

      const addrList = (addrRows as UserAddress[]) ?? [];
      setAddresses(addrList);
      if (addrList[0]) setSelectedAddressId(addrList[0].id);

      for (const s of settings ?? []) {
        if (s.key === 'dairy_location') setDairyLocation(s.value as DairyLocationSetting);
        if (s.key === 'delivery_pricing') setDeliveryPricing(s.value as any);
      }
    })();
  }, [profile?.id]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0],
    [products, selectedProductId]
  );

  const subtotal = useMemo(() => {
    if (!activeProduct) return 0;
    return Number(((activeProduct.current_price_per_unit * quantityMl) / activeProduct.base_unit_ml).toFixed(2));
  }, [activeProduct, quantityMl]);

  const deliveryCharge = useMemo(() => {
    if (deliveryMethod === 'self_pickup') return 0;
    if (deliveryPricing.free_above > 0 && subtotal >= deliveryPricing.free_above) return 0;
    return deliveryPricing.default_charge ?? 0;
  }, [deliveryMethod, deliveryPricing, subtotal]);

  const totalPayable = subtotal + deliveryCharge;

  const formatQty = (ml: number) => (ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`);

  const handleConfirmOrder = async () => {
    if (!activeProduct) return;
    if (deliveryMethod === 'home_delivery' && !selectedAddressId) {
      Alert.alert(t('brand.name'), t('customer.selectAddress'));
      return;
    }

    setSubmitting(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const idempotencyKey = `ord_${profile?.id}_${Date.now()}`;

      const { data, error } = await supabase.rpc('create_order_tx', {
        p_product_id: activeProduct.id,
        p_quantity_ml: quantityMl,
        p_delivery_method: deliveryMethod,
        p_delivery_slot_id: selectedSlotId || null,
        p_scheduled_date: todayIso,
        p_address_id: deliveryMethod === 'home_delivery' ? selectedAddressId : null,
        p_payment_method: paymentMethod,
        p_notes: notes.trim() || null,
        p_idempotency_key: idempotencyKey,
      });

      if (error) {
        Alert.alert(t('brand.name'), error.message);
        return;
      }

      if (paymentMethod === 'online' && data?.order_id) {
        await launchCashfreeCheckout(data.order_id, {
          onVerify: () => {
            Alert.alert(t('brand.name'), t('customer.orderPlacedSuccess', { orderNumber: data.order_number }));
            navigation.goBack();
          },
          onError: (msg) => {
            Alert.alert(t('brand.name'), `${msg}\nOrder ${data.order_number} saved with pending payment.`);
            navigation.goBack();
          },
        });
      } else {
        Alert.alert(t('brand.name'), t('customer.orderPlacedSuccess', { orderNumber: data.order_number }));
        navigation.goBack();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>{t('customer.placeOrder')}</Text>

      {/* 1. Product */}
      <Card>
        <Text style={[styles.label, { color: colors.text }]}>{t('customer.selectProduct')}</Text>
        <View style={styles.chipWrap}>
          {products.map((p) => {
            const active = p.id === activeProduct?.id;
            return (
              <TouchableOpacity
                key={p.id}
                onPress={() => setSelectedProductId(p.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontWeight: '600' }}>
                  {isHi ? p.name_hi : p.name} (₹{p.current_price_per_unit}/{p.unit_label})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 2. Quantity */}
        <Text style={[styles.label, { color: colors.text, marginTop: Spacing.md }]}>
          {t('customer.selectQuantity')}
        </Text>
        <View style={styles.chipWrap}>
          {(activeProduct?.available_quantities_ml ?? [250, 500, 1000, 2000, 5000]).map((ml) => {
            const active = ml === quantityMl;
            return (
              <TouchableOpacity
                key={ml}
                onPress={() => setQuantityMl(ml)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontWeight: '600' }}>
                  {formatQty(ml)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      {/* 3. Delivery Method */}
      <Card>
        <Text style={[styles.label, { color: colors.text }]}>{t('customer.deliveryMethod')}</Text>
        <View style={styles.chipWrap}>
          {(['home_delivery', 'self_pickup'] as DeliveryMethod[]).map((method) => {
            const active = deliveryMethod === method;
            return (
              <TouchableOpacity
                key={method}
                onPress={() => setDeliveryMethod(method)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontWeight: '600' }}>
                  {method === 'home_delivery' ? t('customer.homeDelivery') : t('customer.selfPickup')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {deliveryMethod === 'home_delivery' ? (
          <View style={{ marginTop: Spacing.md }}>
            <Text style={[styles.label, { color: colors.text }]}>{t('customer.selectAddress')}</Text>
            {addresses.map((addr) => {
              const active = addr.id === selectedAddressId;
              return (
                <TouchableOpacity
                  key={addr.id}
                  onPress={() => setSelectedAddressId(addr.id)}
                  style={[
                    styles.addrBox,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primarySoft : colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{addr.label}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                    {addr.house_number}, {addr.street}, {addr.area_locality} - {addr.pincode}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <View style={[styles.addrBox, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, marginTop: Spacing.md }]}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{t('customer.dairyPickupInfo')}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>
              {dairyLocation?.configured && dairyLocation.address
                ? dairyLocation.address
                : t('customer.dairyNotConfigured')}
            </Text>
          </View>
        )}

        {/* 4. Slot */}
        <Text style={[styles.label, { color: colors.text, marginTop: Spacing.md }]}>
          {t('customer.selectSlot')}
        </Text>
        <View style={styles.chipWrap}>
          {slots.map((slot) => {
            const active = slot.id === selectedSlotId;
            return (
              <TouchableOpacity
                key={slot.id}
                onPress={() => setSelectedSlotId(slot.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontSize: 12, fontWeight: '600' }}>
                  {isHi ? slot.label_hi : slot.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      {/* 5. Payment & Summary */}
      <Card>
        <Text style={[styles.label, { color: colors.text }]}>{t('customer.paymentMethod')}</Text>
        <View style={styles.chipWrap}>
          {(['online', 'cash'] as PaymentMethod[]).map((pm) => {
            const active = paymentMethod === pm;
            return (
              <TouchableOpacity
                key={pm}
                onPress={() => setPaymentMethod(pm)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontWeight: '600' }}>
                  {pm === 'online' ? t('customer.payOnline') : t('customer.payCash')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ marginTop: Spacing.md }}>
          <Input
            label={t('customer.orderPreferences')}
            placeholder="Gate code, call on arrival, etc."
            value={notes}
            onChangeText={setNotes}
          />
        </View>

        <View style={styles.summaryRow}>
          <Text style={{ color: colors.textSecondary }}>{t('customer.subtotal')}</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>₹{subtotal.toFixed(2)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={{ color: colors.textSecondary }}>{t('customer.deliveryCharge')}</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>₹{deliveryCharge.toFixed(2)}</Text>
        </View>
        <View style={[styles.summaryRow, { marginTop: Spacing.sm }]}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{t('customer.totalPayable')}</Text>
          <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 18 }}>₹{totalPayable.toFixed(2)}</Text>
        </View>

        <Button
          title={t('customer.confirmOrder')}
          onPress={handleConfirmOrder}
          loading={submitting}
          style={{ marginTop: Spacing.md }}
        />
      </Card>
    </Screen>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  label: { fontSize: 14, fontWeight: '700', marginBottom: Spacing.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  addrBox: {
    padding: Spacing.md,
    borderRadius: Radius.sm,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
});
