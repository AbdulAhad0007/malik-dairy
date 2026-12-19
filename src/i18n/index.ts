import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './en';
import hi from './hi';
import { LanguageCode } from '../types/database';

const LANG_STORAGE_KEY = 'malik_dairy_lang_pref';

const deviceLang = Localization.getLocales()[0]?.languageCode === 'hi' ? 'hi' : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
  },
  lng: deviceLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export async function loadSavedLanguage(): Promise<LanguageCode> {
  const saved = await AsyncStorage.getItem(LANG_STORAGE_KEY);
  if (saved === 'en' || saved === 'hi') {
    await i18n.changeLanguage(saved);
    return saved;
  }
  return deviceLang;
}

export async function setAppLanguage(lang: LanguageCode): Promise<void> {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(LANG_STORAGE_KEY, lang);
}

export default i18n;
