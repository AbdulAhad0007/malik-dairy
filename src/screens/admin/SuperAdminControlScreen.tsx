import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { DairyLocationSetting } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

export const SuperAdminControlScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  // Staff assignment state
  const [staffName, setStaffName] = useState('');
  const [staffMobile, setStaffMobile] = useState('');
  const [staffRole, setStaffRole] = useState<'admin' | 'delivery_partner'>('delivery_partner');
  const [vehicleNumber, setVehicleNumber] = useState('');

  // Dairy location state
  const [dairyAddress, setDairyAddress] = useState('');
  const [dairyLat, setDairyLat] = useState('');
  const [dairyLng, setDairyLng] = useState('');
  const [pickupInstr, setPickupInstr] = useState('');

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [{ data: locSetting }, { data: logs }] = await Promise.all([
        supabase.from('business_settings').select('value').eq('key', 'dairy_location').maybeSingle(),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(20),
      ]);

      if (locSetting?.value) {
        const val = locSetting.value as DairyLocationSetting;
        setDairyAddress(val.address ?? '');
        setDairyLat(val.latitude != null ? String(val.latitude) : '');
        setDairyLng(val.longitude != null ? String(val.longitude) : '');
        setPickupInstr(val.pickup_instructions ?? '');
      }
      setAuditLogs(logs ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssignStaff = async () => {
    const { data, error } = await supabase.functions.invoke('manage-staff', {
      body: {
        action: 'assign',
        full_name: staffName.trim(),
        mobile_number: staffMobile.trim(),
        role_code: staffRole,
        vehicle_number: staffRole === 'delivery_partner' ? vehicleNumber.trim() : undefined,
      },
    });
    if (error || data?.error) {
      Alert.alert(t('brand.name'), data?.error ?? error?.message ?? t('common.errorGeneric'));
      return;
    }
    Alert.alert(t('brand.name'), `Assigned ${staffRole} role to ${staffMobile}`);
    setStaffName('');
    setStaffMobile('');
    setVehicleNumber('');
    loadData();
  };

  const handleSaveDairyLocation = async () => {
    const lat = Number(dairyLat);
    const lng = Number(dairyLng);
    if (!dairyAddress.trim() || Number.isNaN(lat) || Number.isNaN(lng)) {
      Alert.alert(t('brand.name'), 'Enter valid dairy address, latitude, and longitude.');
      return;
    }
    const { error } = await supabase
      .from('business_settings')
      .update({
        value: {
          configured: true,
          name: 'Malik Dairy',
          address: dairyAddress.trim(),
          latitude: lat,
          longitude: lng,
          pickup_instructions: pickupInstr.trim() || null,
        },
      })
      .eq('key', 'dairy_location');

    if (error) Alert.alert(t('brand.name'), error.message);
    else Alert.alert(t('brand.name'), 'Dairy pickup location saved.');
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadData}>
      <Text style={[styles.heading, { color: colors.text }]}>{t('admin.staffManagement')}</Text>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Add / Authorize Staff</Text>
        <View style={styles.rowGap}>
          {(['delivery_partner', 'admin'] as const).map((r) => {
            const active = staffRole === r;
            return (
              <TouchableOpacity
                key={r}
                onPress={() => setStaffRole(r)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? colors.primaryText : colors.text, fontWeight: '600' }}>
                  {r === 'admin' ? 'Admin' : 'Delivery Partner'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Input label={t('auth.fullName')} value={staffName} onChangeText={setStaffName} />
        <Input
          label={t('auth.mobileLabel')}
          keyboardType="phone-pad"
          maxLength={10}
          value={staffMobile}
          onChangeText={setStaffMobile}
        />
        {staffRole === 'delivery_partner' && (
          <Input label="Vehicle Number" value={vehicleNumber} onChangeText={setVehicleNumber} />
        )}
        <Button title="Authorize Staff" onPress={handleAssignStaff} />
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('admin.businessSettings')} — Dairy Location</Text>
        <Input label="Dairy Pickup Address" value={dairyAddress} onChangeText={setDairyAddress} />
        <Input label="Latitude" keyboardType="numeric" value={dairyLat} onChangeText={setDairyLat} />
        <Input label="Longitude" keyboardType="numeric" value={dairyLng} onChangeText={setDairyLng} />
        <Input label="Pickup Instructions" value={pickupInstr} onChangeText={setPickupInstr} />
        <Button title={t('common.save')} onPress={handleSaveDairyLocation} />
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('admin.auditLogs')}</Text>
        {auditLogs.map((log) => (
          <View key={log.id} style={styles.logRow}>
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{log.action}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              {log.entity_type} • {new Date(log.created_at).toLocaleString()}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
};

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginBottom: Spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.sm },
  rowGap: { flexDirection: 'row', gap: 8, marginBottom: Spacing.md },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.sm, borderWidth: 1 },
  logRow: { paddingVertical: 6 },
});
