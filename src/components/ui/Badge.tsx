import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Radius, Spacing } from '../../theme/tokens';

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const Badge: React.FC<{ label: string; tone?: Tone }> = ({ label, tone = 'neutral' }) => {
  const { colors } = useTheme();
  const map: Record<Tone, { bg: string; fg: string }> = {
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.infoSoft, fg: colors.info },
    neutral: { bg: colors.surfaceAlt, fg: colors.textSecondary },
  };
  const { bg, fg } = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
};

export function getStatusTone(status: string): Tone {
  switch (status) {
    case 'delivered':
    case 'paid':
    case 'refund_successful':
      return 'success';
    case 'cancelled':
    case 'failed':
      return 'danger';
    case 'out_for_delivery':
    case 'picked_up':
    case 'assigned':
    case 'ready_for_pickup':
      return 'info';
    case 'confirmed':
    case 'preparing':
    case 'refund_initiated':
      return 'warning';
    default:
      return 'neutral';
  }
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 12, fontWeight: '600' },
});
