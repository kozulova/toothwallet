import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import { currentLanguage } from '@/lib/settings';

import en from './en.json';
import uk from './uk.json';

void i18next.use(initReactI18next).init({
  lng: currentLanguage(),
  fallbackLng: 'en',
  resources: { en: { translation: en }, uk: { translation: uk } },
  interpolation: { escapeValue: false }, // React already escapes.
});
