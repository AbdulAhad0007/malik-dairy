import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/useAuthStore';
import { supabase } from '../../lib/supabase';
import { AppNotification } from '../../types/database';
import { Spacing } from '../../theme/tokens';

export const NotificationsScreen: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const isHi = i18n.language === 'hi';

  const loadNotifs = useCallback(async () => {
    if (!profile?.id) return;
    setRefreshing(true);
    try {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(50);
      setItems((data as AppNotification[]) ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const markRead = async (id: string) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAllRead = async () => {
    if (!profile?.id) return;
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <Screen refreshing={refreshing} onRefresh={loadNotifs}>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('customer.notifications')}</Text>
        {items.some((i) => !i.is_read) && (
          <Button title="Mark All Read" variant="outline" onPress={markAllRead} style={{ minHeight: 36, paddingVertical: 6 }} />
        )}
      </View>

      {items.length === 0 ? (
        <Card>
          <Text style={{ color: colors.textSecondary }}>No notifications yet.</Text>
        </Card>
      ) : (
        items.map((n) => (
          <TouchableOpacity key={n.id} onPress={() => markRead(n.id)}>
            <Card style={!n.is_read ? { borderColor: colors.primary, backgroundColor: colors.primarySoft } : undefined}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
                {isHi ? n.title_hi : n.title}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>
                {isHi ? n.body_hi : n.body}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
                {new Date(n.created_at).toLocaleString()}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  heading: { fontSize: 20, fontWeight: '700' },
});
