import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enBackend from '../../../cmd/g3m-battery/locales/en.json';
import zhBackend from '../../../cmd/g3m-battery/locales/zh-CN.json';
import en from './locales/en/common.json';
import zh from './locales/zh-CN/common.json';

const resources = {
  en: { common: en, backend: enBackend },
  'zh-CN': { common: zh, backend: zhBackend },
};
export type Locale = keyof typeof resources;
export type Language = 'auto' | Locale;
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof resources.en;
  }
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  document.title = i18n.t('backend:title');
});
void i18n.use(initReactI18next).init({
  resources,
  lng: navigator.language.startsWith('zh') ? 'zh-CN' : 'en',
  fallbackLng: 'en',
  defaultNS: 'common',
  initAsync: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});
export const t = i18n.t.bind(i18n);
export default i18n;
