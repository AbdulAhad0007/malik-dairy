import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import './src/i18n';
import { loadSavedLanguage } from './src/i18n';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { useAuthStore } from './src/store/useAuthStore';
import { RootNavigator } from './src/navigation/RootNavigator';

function AppShell() {
  const { isDark } = useTheme();
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    loadSavedLanguage();
    initialize();
  }, [initialize]);

  return (
    <>
      <StatusBar style="dark" />
      <RootNavigator />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
