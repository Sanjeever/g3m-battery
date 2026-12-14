import i18n, { t, type Locale, type Language } from './i18n';

export interface LanguageState {
  preference: Language;
  locale: Locale;
}
type DeviceError = 'read' | 'enumerate' | 'disconnected' | 'unknownError';
export interface HistoryPoint {
  at: number;
  percent: number;
  transport: 'wired' | 'receiver' | 'unknownTransport';
  charge: 'normal' | 'charging' | 'full' | 'unknownCharge';
}
export interface HistoryBand {
  from: number;
  to: number;
  kind: 'active' | 'charge' | 'gap' | 'incident' | 'other';
}
export interface HistoryEvent {
  kind: DeviceError | 'completed' | 'chargeEnd' | 'interruption';
  started_at: number;
  ended_at: number;
  message: string;
  start_percent: number;
  end_percent: number;
}
export interface HistoryView {
  from: number;
  to: number;
  current: Omit<HistoryPoint, 'at'> & {
    error: '' | DeviceError;
    detail: string;
    updated_at: number;
    last_valid: HistoryPoint | null;
  };
  segments: HistoryPoint[][];
  bands: HistoryBand[];
  events: HistoryEvent[];
  remaining: number | null;
  remaining_reason:
    | ''
    | 'reasonIncident'
    | 'reasonSamples'
    | 'reasonSession'
    | 'reasonState'
    | 'reasonStale'
    | 'reasonDrop';
  current_charging: number | null;
  last_charging: number | null;
  last_discharge: number | null;
  history_error: string;
}
declare global {
  interface Window {
    go: {
      main: {
        App: {
          GetHistory(hours: number): Promise<HistoryView>;
          RefreshBattery(): Promise<void>;
          GetLanguage(): Promise<LanguageState>;
          SetLanguage(value: Language): Promise<LanguageState>;
        };
      };
    };
    runtime: {
      EventsOn(name: string, callback: (...args: any[]) => void): () => void;
      WindowMinimise(): void;
      WindowToggleMaximise(): void;
      WindowIsMaximised(): Promise<boolean>;
      Quit(): void;
    };
  }
}
export function backend() {
  return window.go.main.App;
}
export function dateTime(at: number, part: 'day' | 'time' | 'full' = 'full') {
  const date = new Date(at * 1000);
  const day = date.toLocaleDateString(i18n.language, { month: '2-digit', day: '2-digit' });
  const time = date.toLocaleTimeString(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return part === 'day' ? day : part === 'time' ? time : day + ' ' + time;
}
export function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (seconds > 0 && minutes === 0) return t('underMinute');
  const hours = Math.floor(minutes / 60);
  return [
    hours ? hours + ' ' + t('hour') : '',
    minutes % 60 || !hours ? (minutes % 60) + ' ' + t('minute') : '',
  ]
    .filter(Boolean)
    .join(' ');
}
export function eventTitle({ kind }: HistoryEvent) {
  if (kind === 'completed' || kind === 'chargeEnd' || kind === 'interruption') return t(kind);
  return t(`backend:${kind}`);
}
