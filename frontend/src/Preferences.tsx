import { useEffect, useLayoutEffect, useState } from 'react';
import { Languages, Sun, Moon, Monitor, Check, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { backend, type LanguageState } from './api';
import i18n, { type Language } from './i18n';

const themes = { system: Monitor, light: Sun, dark: Moon };
type Theme = keyof typeof themes;
const languages = ['auto', 'en', 'zh-CN'] as const;

export function Hint({ text, children }: { text: string; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent sideOffset={6}>{text}</TooltipContent>
    </Tooltip>
  );
}

export function useAppearance() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('appearance');
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  });
  const [system, setSystem] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setSystem(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const dark = theme === 'system' ? system : theme === 'dark';
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return { theme, dark, setTheme };
}

export function Tools({
  appearance,
  updatedAt,
  onError,
}: {
  appearance: ReturnType<typeof useAppearance>;
  updatedAt: string;
  onError: (error: string) => void;
}) {
  const { t } = useTranslation(['common', 'backend']);
  const { theme, setTheme } = appearance;
  const [language, setLanguage] = useState<Language>('auto');
  const [busy, setBusy] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const Icon = themes[theme];
  function applyLanguage(value: LanguageState) {
    setLanguage(value.preference);
    void i18n.changeLanguage(value.locale);
  }
  useEffect(() => {
    let active = true;
    backend()
      .GetLanguage()
      .then((value) => {
        if (active) applyLanguage(value);
      })
      .catch((err) => {
        if (active) onError(i18n.t('preferencesError') + ' · ' + String(err));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);
  async function saveLanguage(pref: Language) {
    setBusy(true);
    try {
      applyLanguage(await backend().SetLanguage(pref));
    } catch (e) {
      onError(t('saveError') + ' · ' + String(e));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setRefreshing(true);
    try {
      await backend().RefreshBattery();
    } catch (e) {
      onError(t('refreshError') + ' · ' + String(e));
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <div className="tools">
      {updatedAt && (
        <span>
          {t('lastSample')} <time>{updatedAt}</time>
        </span>
      )}
      <Hint text={t('backend:refresh')}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('backend:refresh')}
          disabled={refreshing}
          onClick={refresh}
        >
          <RefreshCw className={refreshing ? 'animate-spin' : ''} />
        </Button>
      </Hint>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('language')}
            title={t('language')}
            disabled={busy}
          >
            <Languages />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {languages.map((pref) => (
            <DropdownMenuItem key={pref} onSelect={() => void saveLanguage(pref)}>
              {pref === 'auto' ? t('system') : pref === 'en' ? 'English' : '简体中文'}
              {pref === language && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t('theme')} title={t('theme')}>
            <Icon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(Object.keys(themes) as Theme[]).map((value) => {
            const Item = themes[value];
            return (
              <DropdownMenuItem
                key={value}
                onSelect={() => {
                  try {
                    localStorage.setItem('appearance', value);
                    setTheme(value);
                  } catch (e) {
                    onError(t('saveError') + ' · ' + String(e));
                  }
                }}
              >
                <Item />
                {t(value)}
                {theme === value && <Check className="ml-auto" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
