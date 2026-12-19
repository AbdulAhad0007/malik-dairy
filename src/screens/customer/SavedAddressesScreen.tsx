import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Edit2, Plus, Trash2 } from 'lucide-react-native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_ADDRESSES } from '../../data/mockData';
import { UserAddress } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

const EMPTY_FORM = {
  label: 'Home',
  house_number: '',
  street: '',
  area_locality: '',
  landmark: '',
  pincode: '',
  additional_info: '',
};

export const SavedAddressesScreen: React.FC = () => {
  const { colors } = useTheme();
  const profile = useAuthStore((s) => s.profile);

  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadAddresses = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAddresses([...MOCK_ADDRESSES]);
      return;
    }
    if (!profile?.id) return;
    const { data } = await supabase
      .from('user_addresses')
      .select('*')
      .eq('user_id', profile.id)
      .order('is_default', { ascending: false });
    setAddresses((data as UserAddress[]) ?? []);
  }, [profile?.id]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (addr: UserAddress) => {
    setEditingId(addr.id);
    setForm({
      label: addr.label ?? 'Home',
      house_number: addr.house_number ?? '',
      street: addr.street ?? '',
      area_locality: addr.area_locality ?? '',
      landmark: addr.landmark ?? '',
      pincode: addr.pincode ?? '',
      additional_info: addr.additional_info ?? '',
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.house_number.trim() || !form.street.trim() || !form.area_locality.trim() || !/^\d{6}$/.test(form.pincode.trim())) {
      Alert.alert('Malik Dairy', 'Please enter house number, street, area/locality, and a valid 6-digit pincode.');
      return;
    }

    setSaving(true);
    try {
      if (!isSupabaseConfigured) {
        if (editingId) {
          const idx = MOCK_ADDRESSES.findIndex((a) => a.id === editingId);
          if (idx >= 0) {
            MOCK_ADDRESSES[idx] = {
              ...MOCK_ADDRESSES[idx],
              ...form,
              landmark: form.landmark.trim() || null,
              additional_info: form.additional_info.trim() || null,
            };
          }
        } else {
          MOCK_ADDRESSES.unshift({
            id: `addr-${Date.now()}`,
            user_id: profile?.id ?? 'local-unconfigured-user',
            label: form.label.trim() || 'Home',
            house_number: form.house_number.trim(),
            street: form.street.trim(),
            area_locality: form.area_locality.trim(),
            landmark: form.landmark.trim() || null,
            pincode: form.pincode.trim(),
            additional_info: form.additional_info.trim() || null,
            latitude: null,
            longitude: null,
            is_default: MOCK_ADDRESSES.length === 0,
          });
        }
        setAddresses([...MOCK_ADDRESSES]);
        setShowForm(false);
        setEditingId(null);
        return;
      }

      if (editingId) {
        const { error } = await supabase
          .from('user_addresses')
          .update({
            label: form.label.trim() || 'Home',
            house_number: form.house_number.trim(),
            street: form.street.trim(),
            area_locality: form.area_locality.trim(),
            landmark: form.landmark.trim() || null,
            pincode: form.pincode.trim(),
            additional_info: form.additional_info.trim() || null,
          })
          .eq('id', editingId);
        if (error) {
          Alert.alert('Malik Dairy', error.message);
          return;
        }
      } else {
        const { error } = await supabase.from('user_addresses').insert({
          user_id: profile?.id,
          label: form.label.trim() || 'Home',
          house_number: form.house_number.trim(),
          street: form.street.trim(),
          area_locality: form.area_locality.trim(),
          landmark: form.landmark.trim() || null,
          pincode: form.pincode.trim(),
          additional_info: form.additional_info.trim() || null,
          is_default: addresses.length === 0,
        });
        if (error) {
          Alert.alert('Malik Dairy', error.message);
          return;
        }
      }

      setShowForm(false);
      setEditingId(null);
      loadAddresses();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (addrId: string) => {
    Alert.alert('Delete Address', 'Are you sure you want to remove this saved address?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!isSupabaseConfigured) {
            const idx = MOCK_ADDRESSES.findIndex((a) => a.id === addrId);
            if (idx >= 0) MOCK_ADDRESSES.splice(idx, 1);
            setAddresses([...MOCK_ADDRESSES]);
            return;
          }
          await supabase.from('user_addresses').delete().eq('id', addrId);
          loadAddresses();
        },
      },
    ]);
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Saved Addresses</Text>
        <TouchableOpacity
          onPress={openAdd}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          activeOpacity={0.8}
        >
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add New</Text>
        </TouchableOpacity>
      </View>

      {showForm && (
        <Card style={{ borderColor: colors.primary }}>
          <Text style={[styles.formTitle, { color: colors.text }]}>
            {editingId ? 'Edit Delivery Address' : 'Add Delivery Address'}
          </Text>
          <Input
            label="Label (Home / Office / Other)"
            value={form.label}
            onChangeText={(v) => setForm((p) => ({ ...p, label: v }))}
          />
          <Input
            label="House / Flat Number"
            value={form.house_number}
            onChangeText={(v) => setForm((p) => ({ ...p, house_number: v }))}
          />
          <Input
            label="Street / Lane"
            value={form.street}
            onChangeText={(v) => setForm((p) => ({ ...p, street: v }))}
          />
          <Input
            label="Area / Locality"
            value={form.area_locality}
            onChangeText={(v) => setForm((p) => ({ ...p, area_locality: v }))}
          />
          <Input
            label="Landmark (Optional)"
            value={form.landmark}
            onChangeText={(v) => setForm((p) => ({ ...p, landmark: v }))}
          />
          <Input
            label="Pincode"
            keyboardType="number-pad"
            maxLength={6}
            value={form.pincode}
            onChangeText={(v) => setForm((p) => ({ ...p, pincode: v }))}
          />
          <Input
            label="Additional Info (Optional)"
            value={form.additional_info}
            onChangeText={(v) => setForm((p) => ({ ...p, additional_info: v }))}
          />
          <View style={styles.formActions}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              style={{ flex: 1 }}
            />
            <Button
              title={editingId ? 'Update Address' : 'Save Address'}
              onPress={handleSave}
              loading={saving}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      )}

      {addresses.length === 0 ? (
        <Card>
          <Text style={{ color: colors.textSecondary }}>No saved addresses yet. Tap "Add New" to add one.</Text>
        </Card>
      ) : (
        addresses.map((addr) => (
          <Card key={addr.id}>
            <View style={styles.cardTop}>
              <Text style={[styles.addrLabel, { color: colors.text }]}>{addr.label}</Text>
              <View style={styles.iconActions}>
                <TouchableOpacity onPress={() => openEdit(addr)} style={styles.iconTouch}>
                  <Edit2 size={16} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(addr.id)} style={styles.iconTouch}>
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
            <Text style={[styles.addrLine, { color: colors.textSecondary }]}>
              {addr.house_number}, {addr.street}, {addr.area_locality}
            </Text>
            {addr.landmark ? (
              <Text style={[styles.addrMeta, { color: colors.textMuted }]}>Landmark: {addr.landmark}</Text>
            ) : null}
            <Text style={[styles.addrMeta, { color: colors.textMuted }]}>Pincode: {addr.pincode}</Text>
          </Card>
        ))
      )}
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
  heading: { fontSize: 22, fontWeight: '700' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  formTitle: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.md },
  formActions: { flexDirection: 'row', gap: 10, marginTop: Spacing.xs },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  addrLabel: { fontSize: 15, fontWeight: '700' },
  iconActions: { flexDirection: 'row', gap: 12 },
  iconTouch: { padding: 4 },
  addrLine: { fontSize: 14, lineHeight: 20 },
  addrMeta: { fontSize: 12, marginTop: 2 },
});
