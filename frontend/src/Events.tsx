import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BatteryCharging,
  CircleAlert,
  Unplug,
  CircleDashed,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Check,
  ChartNoAxesCombined,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  DialogFooter,
} from '@/components/ui/dialog';
import { eventTitle, dateTime, duration, type HistoryEvent } from './api';

const filters = ['all', 'charge', 'gap', 'incident'] as const;
function category({ kind }: HistoryEvent) {
  if (kind === 'completed' || kind === 'chargeEnd') return 'charge';
  if (kind === 'interruption') return 'gap';
  return 'incident';
}
export default function Events({
  events,
  locate,
}: {
  events: HistoryEvent[];
  locate: (event: HistoryEvent) => void;
}) {
  const { t } = useTranslation(['common', 'backend']);
  const [filter, setFilter] = useState<(typeof filters)[number]>('all');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<HistoryEvent | null>(null);
  const current = events.find(
    (e) => e.started_at === selected?.started_at && e.kind === selected.kind,
  );
  const rows = events.filter((e) => filter === 'all' || category(e) === filter);
  const box = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(6);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      // 预留标题、列头和分页栏，避免窗口缩小时截断最后一行。
      const reserved = 62 + 38 + 56;
      setCount(Math.max(1, Math.floor((entry.contentRect.height - reserved) / 53)));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const pages = Math.max(1, Math.ceil(rows.length / count));
  const active = Math.min(page, pages - 1);
  const label = (e: HistoryEvent) =>
    e.ended_at ? duration(e.ended_at - e.started_at) : t('ongoing');
  return (
    <div className="logs" ref={box}>
      <div className="log-head">
        <h2>
          {t('events')} <span>{rows.length}</span>
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              {t(filter)}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {filters.map((f) => (
              <DropdownMenuItem
                key={f}
                onSelect={() => {
                  setFilter(f);
                  setPage(0);
                }}
              >
                {t(f)}
                {filter === f && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="row heading">
        <span>{t('event')}</span>
        <span>{t('start')}</span>
        <span>{t('end')}</span>
        <span>{t('duration')}</span>
      </div>
      {rows.slice(active * count, (active + 1) * count).map((e) => {
        const kind = category(e);
        const Icon =
          kind === 'gap'
            ? CircleDashed
            : kind === 'charge'
              ? BatteryCharging
              : e.kind === 'disconnected'
                ? Unplug
                : CircleAlert;
        return (
          <button className="row entry" key={e.started_at + e.kind} onClick={() => setSelected(e)}>
            <span>
              <Icon
                size={16}
                style={{ color: kind === 'gap' ? 'var(--muted)' : 'var(--' + kind + ')' }}
              />
              {eventTitle(e)}
            </span>
            <time>{dateTime(e.started_at)}</time>
            <time>{e.ended_at ? dateTime(e.ended_at) : '—'}</time>
            <span>{label(e)}</span>
            <ChevronRight size={15} />
          </button>
        );
      })}
      {!rows.length && <p className="empty">{t('noEvents')}</p>}
      {pages > 1 && (
        <div className="pagination">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('prev')}
            disabled={!active}
            onClick={() => setPage(active - 1)}
          >
            <ChevronLeft />
          </Button>
          <span>
            {active + 1} / {pages}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('next')}
            disabled={active + 1 === pages}
            onClick={() => setPage(active + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      <Dialog
        open={!!current}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        {current && (
          <DialogContent>
            <DialogTitle>{eventTitle(current)}</DialogTitle>
            <DialogDescription>
              {category(current) === 'charge'
                ? t('chargeDetail', { from: current.start_percent, to: current.end_percent })
                : current.kind === 'interruption'
                  ? t('gapDetail')
                  : current.kind === 'disconnected'
                    ? t('backend:noDevice')
                    : current.message}
            </DialogDescription>
            <dl>
              <div>
                <dt>{t('start')}</dt>
                <dd>{dateTime(current.started_at)}</dd>
              </div>
              <div>
                <dt>{t('end')}</dt>
                <dd>{current.ended_at ? dateTime(current.ended_at) : '—'}</dd>
              </div>
              <div>
                <dt>{t('duration')}</dt>
                <dd>{label(current)}</dd>
              </div>
            </dl>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" size="sm">
                  {t('close')}
                </Button>
              </DialogClose>
              <Button size="sm" onClick={() => locate(current)}>
                <ChartNoAxesCombined />
                {t('locate')}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
