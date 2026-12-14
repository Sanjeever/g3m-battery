export interface HistoryPoint {
  at: number;
  percent: number;
  transport: string;
  charge: string;
}

export interface HistoryBand {
  from: number;
  to: number;
  kind: 'charging' | 'gap' | 'incident';
}

export interface HistoryEvent {
  kind: string;
  started_at: number;
  ended_at: number;
  message: string;
}

export interface HistoryView {
  from: number;
  to: number;
  current: {
    percent: number;
    transport: string;
    charge: string;
    error: string;
    detail: string;
    updated_at: number;
    last_valid: HistoryPoint | null;
  };
  segments: HistoryPoint[][];
  bands: HistoryBand[];
  events: HistoryEvent[];
  remaining: string;
  remaining_reason: string;
  current_charging: string;
  last_charging: string;
  last_discharge: string;
  history_error: string;
}

declare global {
  interface Window {
    go: {
      main: {
        App: { GetHistory(hours: number): Promise<HistoryView>; RefreshBattery(): Promise<void> };
      };
    };
    runtime: { EventsOn(name: string, callback: (...args: any[]) => void): () => void };
  }
}

export function backend() {
  return window.go.main.App;
}
export function dateTime(at: number) {
  return new Date(at * 1000).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
export function duration(from: number, to: number) {
  const minutes = Math.floor((to - from) / 60);
  if (minutes < 1) return '不到 1 分钟';
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分钟` : ''}` : `${minutes} 分钟`;
}
