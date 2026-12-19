import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { isSupabaseConfigured } from '../../config/env';
import { useTranslation } from 'react-i18next';
import { Radius, Spacing } from '../../theme/tokens';

export const ConfigBanner: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  if (isSupabaseConfigured) return null;

  return (
    <View style={[styles.box, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}>
      <AlertTriangle size={18} color={colors.warning} />
      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: colors.warning }]}>{t('common.configRequiredTitle')}</Text>
        <Text style={[styles.body, { color: colors.text }]}>{t('common.configRequiredBody')}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: 10,
  },
  textWrap: { flex: 1 },
  title: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  body: { fontSize: 12, lineHeight: 17 },
});
