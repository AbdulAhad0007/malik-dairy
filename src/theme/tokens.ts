export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  tabBar: string;
}

/**
 * Malik Dairy Premium Design System
 * Pure White (#FFFFFF) + Very Dark Forest Green (#102B21) + Deep Green (#174D38)
 */
export const LightColors: ThemeColors = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F9F7',
  primary: '#174D38',
  primaryText: '#FFFFFF',
  primarySoft: '#EDF3EF',
  text: '#102B21',
  textSecondary: '#64736B',
  textMuted: '#88968E',
  border: '#E6ECE8',
  success: '#174D38',
  successSoft: '#EDF3EF',
  warning: '#64736B',
  warningSoft: '#F7F9F7',
  danger: '#8B2635',
  dangerSoft: '#F9ECEE',
  info: '#174D38',
  infoSoft: '#EDF3EF',
  tabBar: '#FFFFFF',
};

export const DarkColors: ThemeColors = {
  background: '#0D1C16',
  surface: '#12261E',
  surfaceAlt: '#173026',
  primary: '#2A7A5A',
  primaryText: '#FFFFFF',
  primarySoft: '#1B382C',
  text: '#FFFFFF',
  textSecondary: '#B5C4BC',
  textMuted: '#7E9187',
  border: '#213D31',
  success: '#4EA885',
  successSoft: '#163327',
  warning: '#B5C4BC',
  warningSoft: '#1B382C',
  danger: '#E07A88',
  dangerSoft: '#3B1B20',
  info: '#4EA885',
  infoSoft: '#163327',
  tabBar: '#0D1C16',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const Radius = {
  sm: 6,
  md: 10,
  lg: 14,
  full: 999,
};
