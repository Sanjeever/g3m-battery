import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mouse, X, CircleAlert, LoaderCircle } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  backend,
  dateTime,
  duration,
  eventTitle,
  type HistoryEvent,
  type HistoryView,
} from './api';
import { Tools, useAppearance } from './Preferences';
import Summary from './Summary';
import Events from './Events';
import { TitleBar } from './TitleBar';
import BatteryChart from './BatteryChart';

export default function App() {
  const { t } = useTranslation(['common', 'backend']);
  const [hours, setHours] = useState(24);
  const [tab, setTab] = useState('summary');
  const [view, setView] = useState<HistoryView | null>(null);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState('');
  const [visible, setVisible] = useState(true);
  const [selected, setSelected] = useState<HistoryEvent>();
  const appearance = useAppearance();
  const request = useRef(0);
  const invalidate = useCallback(() => ++request.current, []);
  const load = useCallback(async () => {
    const id = invalidate();
    try {
      const next = await backend().GetHistory(hours);
      if (id === request.current) {
        setView(next);
        setError('');
      }
    } catch (cause) {
      if (id === request.current) setError(String(cause));
    }
  }, [hours, invalidate]);
  useEffect(() => {
    void load();
    const offChange = window.runtime.EventsOn('history:changed', () => void load());
    const offVisible = window.runtime.EventsOn('history:visibility', (shown: boolean) => {
      setVisible(shown);
      if (shown) void load();
    });
    const onFocus = () => {
      setVisible(true);
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      invalidate();
      offChange();
      offVisible();
      window.removeEventListener('focus', onFocus);
    };
  }, [load, invalidate]);
  const current = view?.current;
  const focus = view?.events.find(
    (e) => e.started_at === selected?.started_at && e.kind === selected.kind,
  );
  const overview = tab === 'summary';
  const issue = error || view?.history_error;
  return (
    <TooltipProvider delayDuration={220}>
      <Tabs
        className="shell"
        value={tab}
        onValueChange={(value) => {
          setTab(value);
          setSelected(undefined);
        }}
      >
        <TitleBar onError={setDetail}>
          <div className="brand">G3M Battery</div>
          <TabsList variant="line" className="nav" aria-label={t('navigation')}>
            <TabsTrigger value="summary">{t('overview')}</TabsTrigger>
            <TabsTrigger value="logs">{t('events')}</TabsTrigger>
            <i className={overview ? '' : 'second'} />
          </TabsList>
          <Tools
            appearance={appearance}
            updatedAt={current?.updated_at ? dateTime(current.updated_at, 'time') : ''}
            onError={setDetail}
          />
        </TitleBar>
        <main>
          <div className="device-row">
            <div className="device">
              <Mouse size={21} />
              <h1>G3M Pro</h1>
              <div className="connection">
                {current?.error ? (
                  <>
                    <CircleAlert size={15} />
                    {t(`backend:${current.error}`)}
                  </>
                ) : current && current.percent >= 0 ? (
                  <>
                    <i />
                    {t(`backend:${current.transport}`)}
                    <span>·</span>
                    {t(`backend:${current.charge}`)}
                    {view?.current_charging != null && (
                      <span>{duration(view.current_charging)}</span>
                    )}
                  </>
                ) : (
                  !issue && t('loading')
                )}
              </div>
            </div>
            <div className="period" role="group" aria-label={t('range')}>
              <i className={hours === 168 ? 'second' : ''} />
              {[24, 168].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === hours}
                  onClick={() => {
                    setHours(n);
                    setSelected(undefined);
                  }}
                >
                  {n === 24 ? t('day') : t('week')}
                </button>
              ))}
            </div>
          </div>
          {issue && (
            <div className="issue" role="alert">
              <CircleAlert size={15} />
              {error ? t('loadError') : t('historyError')}
              <Button size="sm" variant="ghost" onClick={() => setDetail(issue)}>
                {t('details')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                {t('retry')}
              </Button>
            </div>
          )}
          {!view && !error && (
            <LoaderCircle className="m-auto animate-spin" aria-label={t('loading')} />
          )}
          {view && (
            <>
              <TabsContent value="summary" className="panel overview">
                <Summary view={view} />
                <div className="chart-head">
                  <h2>{t('trend')}</h2>
                  {focus ? (
                    <button
                      className="clear"
                      onClick={() => setSelected(undefined)}
                      aria-label={t('clear')}
                    >
                      {eventTitle(focus)} · {dateTime(focus.started_at)}
                      <X size={13} />
                    </button>
                  ) : (
                    <time>
                      {dateTime(view.from)} – {dateTime(view.to)}
                    </time>
                  )}
                </div>
                <BatteryChart
                  key={view.to - view.from}
                  view={view}
                  visible={visible}
                  selected={focus}
                  dark={appearance.dark}
                />
              </TabsContent>
              <TabsContent value="logs" className="panel">
                <Events
                  key={hours}
                  events={view.events}
                  locate={(item) => {
                    setSelected(item);
                    setTab('summary');
                  }}
                />
              </TabsContent>
            </>
          )}
        </main>
      </Tabs>
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail('');
        }}
      >
        <DialogContent>
          <DialogTitle>{t('details')}</DialogTitle>
          <DialogDescription>{detail}</DialogDescription>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
