import React, { createContext, useContext } from 'react';
import { LightColors, ThemeColors } from './tokens';
import { ThemePreference } from '../types/database';

interface ThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  colors: ThemeColors;
  setPreference: (pref: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'light',
  isDark: false,
  colors: LightColors,
  setPreference: async () => {},
});

/**
 * Malik Dairy uses pure white (#FFFFFF) + deep forest green (#102B21)
 * as its single, permanent application theme.
 */
export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <ThemeContext.Provider
      value={{
        preference: 'light',
        isDark: false,
        colors: LightColors,
        setPreference: async () => {},
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
