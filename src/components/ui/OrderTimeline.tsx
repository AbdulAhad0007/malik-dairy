import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, Circle } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { useTranslation } from 'react-i18next';
import { DeliveryMethod, OrderStatus } from '../../types/database';
import { Spacing } from '../../theme/tokens';

const HOME_STEPS: OrderStatus[] = [
  'confirmed',
  'preparing',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
];

const PICKUP_STEPS: OrderStatus[] = [
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'delivered',
];

export const OrderTimeline: React.FC<{
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
}> = ({ status, deliveryMethod }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  if (status === 'cancelled' || status === 'failed') {
    return (
      <View style={styles.row}>
        <Circle size={16} color={colors.danger} />
        <Text style={[styles.label, { color: colors.danger, fontWeight: '700' }]}>
          {t(`statuses.${status}`)}
        </Text>
      </View>
    );
  }

  const steps = deliveryMethod === 'self_pickup' ? PICKUP_STEPS : HOME_STEPS;
  const activeIdx = steps.indexOf(status);

  return (
    <View style={styles.container}>
      {steps.map((step, idx) => {
        const done = activeIdx >= idx;
        return (
          <View key={step} style={styles.row}>
            {done ? (
              <CheckCircle2 size={18} color={colors.primary} />
            ) : (
              <Circle size={18} color={colors.border} />
            )}
            <Text
              style={[
                styles.label,
                {
                  color: done ? colors.text : colors.textMuted,
                  fontWeight: done ? '600' : '400',
                },
              ]}
            >
              {t(`statuses.${step}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: Spacing.sm, marginVertical: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontSize: 13 },
});
