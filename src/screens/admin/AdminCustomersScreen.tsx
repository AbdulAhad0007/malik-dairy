import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Filter, Phone } from 'lucide-react-native';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { isSupabaseConfigured } from '../../config/env';
import { MOCK_CUSTOMERS } from '../../data/mockData';
import { Profile } from '../../types/database';
import { Radius, Spacing } from '../../theme/tokens';

type StatusFilter = 'all' | 'active' | 'disabled';

export const AdminCustomersScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [customers, setCustomers] = useState<Profile[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setCustomers(MOCK_CUSTOMERS);
      return;
    }
    setRefreshing(true);
    try {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      setCustomers((data as Profile[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const callCustomer = (phone: string) => {
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Malik Dairy', `Unable to open dialer for ${phone}`);
    });
  };

  const filtered = customers.filter((c) => {
    const matchesQuery =
      c.full_name.toLowerCase().includes(query.toLowerCase()) ||
      c.mobile_number.includes(query);
    if (!matchesQuery) return false;
    if (statusFilter === 'active') return c.is_active;
    if (statusFilter === 'disabled') return !c.is_active;
    return true;
  });

  return (
    <Screen refreshing={refreshing} onRefresh={loadCustomers}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('tabs.customers')}</Text>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowFilters((v) => !v)}
          style={[
            styles.filterBtn,
            {
              backgroundColor: showFilters || statusFilter !== 'all' ? colors.primary : colors.surfaceAlt,
              borderColor: showFilters || statusFilter !== 'all' ? colors.primary : colors.border,
            },
          ]}
        >
          <Filter
            size={15}
            color={showFilters || statusFilter !== 'all' ? '#FFFFFF' : colors.text}
          />
          <Text
            style={{
              color: showFilters || statusFilter !== 'all' ? '#FFFFFF' : colors.text,
              fontSize: 12,
              fontWeight: '600',
            }}
          >
            Filter
          </Text>
        </TouchableOpacity>
      </View>

      <Input placeholder={t('common.search')} value={query} onChangeText={setQuery} />

      {showFilters && (
        <View style={styles.filterChips}>
          {(['all', 'active', 'disabled'] as StatusFilter[]).map((f) => {
            const active = statusFilter === f;
            return (
              <TouchableOpacity
                key={f}
                onPress={() => setStatusFilter(f)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {f.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {filtered.map((c) => (
        <Card key={c.id} style={styles.customerCard}>
          <View style={styles.cardRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { color: colors.text }]}>{c.full_name}</Text>
                <Badge
                  label={c.is_active ? 'Active' : 'Disabled'}
                  tone={c.is_active ? 'success' : 'danger'}
                />
              </View>
              <Text style={{ color: colors.textSecondary, marginTop: 4, fontSize: 13 }}>
                {c.mobile_number}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => callCustomer(c.mobile_number)}
              style={[styles.callBtn, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}
              accessibilityLabel={`Call ${c.full_name}`}
            >
              <Phone size={18} color={colors.primary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </Card>
      ))}
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  filterChips: { flexDirection: 'row', gap: 8, marginBottom: Spacing.md },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  customerCard: { padding: Spacing.md },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700' },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
