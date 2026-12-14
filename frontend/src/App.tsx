import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Spinner, Tabs } from '@heroui/react';
import {
  ArrowClockwiseIcon,
  BatteryChargingIcon,
  BatteryHighIcon,
  CaretDownIcon,
  InfoIcon,
  PlugIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { backend, dateTime, duration, type HistoryEvent, type HistoryView } from './api';
import BatteryChart from './BatteryChart';

export default function App() {
  const [hours, setHours] = useState(24);
  const [view, setView] = useState<HistoryView | null>(null);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<HistoryEvent | null>(null);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<{ title: string; message: string } | null>(null);
  const [compact, setCompact] = useState(window.innerHeight < 600);
  const request = useRef(0);
  const invalidate = useCallback(() => ++request.current, []);

  useEffect(() => {
    const resize = () => setCompact(window.innerHeight < 600);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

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
    const offChange = window.runtime.EventsOn('history:changed', () => {
      void load();
    });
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

  async function refresh() {
    setRefreshing(true);
    try {
      await backend().RefreshBattery();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setRefreshing(false);
    }
  }

  const current = view?.current;
  const healthy = current && !current.error && current.percent >= 0;
  const charging = healthy && current.charge === '正在充电';
  const tone = !healthy ? 'muted' : current.percent < 20 ? 'low' : charging ? 'charging' : 'normal';
  const StatusIcon = charging ? BatteryChargingIcon : BatteryHighIcon;
  const selectedEvent =
    view?.events.find(
      (event) => event.started_at === selected?.started_at && event.kind === selected.kind,
    ) ?? null;
  const pageSize = compact ? 1 : 2;
  const pages = Math.max(1, Math.ceil((view?.events.length ?? 0) / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const events =
    view?.events.slice(currentPage * pageSize, currentPage * pageSize + pageSize) ?? [];

  return (
    <main className="app-shell">
      <header className="page-header">
        <div className="flex items-center gap-3">
          <span className="brand-mark">
            <BatteryHighIcon size={23} weight="duotone" />
          </span>
          <div>
            <h1>电量历史</h1>
            <p className="device-name">G3M Pro</p>
          </div>
        </div>
        <Button
          variant="tertiary"
          size="sm"
          onPress={refresh}
          isDisabled={refreshing}
          aria-label="刷新电量"
        >
          <ArrowClockwiseIcon size={17} className={refreshing ? 'animate-spin' : ''} />
          刷新
        </Button>
      </header>

      {error && (
        <div role="alert" className="error-banner">
          <WarningCircleIcon size={18} />
          <span>{error}</span>
          <Button size="sm" variant="tertiary" onPress={() => void load()}>
            重试
          </Button>
        </div>
      )}
      {view?.history_error && (
        <div role="alert" className="error-banner">
          <WarningCircleIcon size={18} />
          <span>历史记录异常</span>
          <Button
            variant="tertiary"
            size="sm"
            onPress={() => setDetail({ title: '历史记录异常', message: view.history_error })}
          >
            详情
          </Button>
        </div>
      )}

      {!view ? (
        <div className="loading-state" aria-label="正在读取历史">
          {!error && <Spinner size="sm" />}
        </div>
      ) : (
        <>
          <section className="overview" aria-label="当前电量">
            <div className={`battery-summary ${tone}`}>
              <span className="metric-label">当前电量</span>
              <div className="battery-number">
                <StatusIcon size={37} weight="duotone" />
                <span>
                  {healthy ? current.percent : '—'}
                  {healthy && <small>%</small>}
                </span>
              </div>
              <div className="status-line">
                {healthy ? (
                  <>
                    <span className="status-dot" />
                    {current.transport}
                    <span className="status-separator">·</span>
                    {current.charge === '普通状态' ? '未充电' : current.charge}
                  </>
                ) : (
                  <span>{view.current.error || '正在读取'}</span>
                )}
              </div>
            </div>
            <div className="remaining-summary">
              <span className="metric-label">
                预计剩余 <span className="estimate-tag">估算</span>
              </span>
              <div className="remaining-value">{view.remaining}</div>
              {view.remaining_reason && (
                <Button
                  variant="tertiary"
                  size="sm"
                  className="reason-button"
                  onPress={() => setDetail({ title: '暂无估算', message: view.remaining_reason })}
                >
                  <InfoIcon size={14} />
                  查看原因
                </Button>
              )}
              {view.current_charging && (
                <p className="muted-text">
                  <PlugIcon size={15} />
                  本次充电 {view.current_charging}
                </p>
              )}
            </div>
            {view.current.error && view.current.last_valid && (
              <p className="last-valid">
                上次记录 {view.current.last_valid.percent}% · {dateTime(view.current.last_valid.at)}
              </p>
            )}
          </section>

          <section className="chart-section" aria-label="电量趋势">
            <div className="chart-toolbar">
              <h2>电量趋势</h2>
              <Tabs
                aria-label="历史范围"
                selectedKey={String(hours)}
                onSelectionChange={(key) => {
                  setHours(Number(key));
                  setSelected(null);
                  setPage(0);
                }}
              >
                <Tabs.ListContainer>
                  <Tabs.List>
                    <Tabs.Tab id="24">
                      24 小时
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="168">
                      7 天<Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            </div>
            <BatteryChart view={view} visible={visible} selected={selectedEvent} />
            <div className="chart-footer">
              <div className="legend">
                <span>
                  <i className="legend-line" />
                  电量
                </span>
                <span>
                  <i className="legend-charge" />
                  充电
                </span>
                <span>
                  <i className="legend-incident" />
                  异常
                </span>
                <span>
                  <i className="legend-gap" />
                  无记录
                </span>
              </div>
              <span className="range-label">
                {dateTime(view.from)} — {dateTime(view.to)}
              </span>
            </div>
          </section>

          <section className="observations" aria-label="充放电观测">
            <div>
              <span className="metric-label">最近完整充电</span>
              <span>{view.last_charging}</span>
            </div>
            <div>
              <span className="metric-label">最近 100% → 20% 观测</span>
              <span>{view.last_discharge}</span>
            </div>
          </section>

          <section className="events-section" aria-label="设备事件">
            <Button
              variant="tertiary"
              className="events-toggle"
              onPress={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              aria-controls="event-list"
            >
              <span>
                设备事件 <span className="event-count">{view.events.length}</span>
              </span>
              <CaretDownIcon size={16} className={expanded ? 'rotate-180' : ''} />
            </Button>
            {expanded && (
              <div id="event-list" className="event-list">
                {view.events.length === 0 ? (
                  <p className="events-empty">此时间段没有设备事件</p>
                ) : (
                  events.map((event) => (
                    <div
                      key={`${event.started_at}-${event.kind}`}
                      className={`event-row ${selectedEvent === event ? 'selected' : ''}`}
                    >
                      <button
                        className="event-select"
                        onClick={() => setSelected(event)}
                        aria-label={`${event.kind} ${dateTime(event.started_at)}`}
                      >
                        <span className="event-kind">{event.kind}</span>
                        <span className="event-time">{dateTime(event.started_at)}</span>
                        <span className="event-duration">
                          {event.ended_at ? duration(event.started_at, event.ended_at) : '进行中'}
                        </span>
                      </button>
                      <Button
                        variant="tertiary"
                        size="sm"
                        className="event-detail"
                        onPress={() =>
                          setDetail({
                            title: event.kind,
                            message: `${dateTime(event.started_at)} 至 ${event.ended_at ? dateTime(event.ended_at) : '现在'}\n\n${event.message}`,
                          })
                        }
                      >
                        详情
                      </Button>
                    </div>
                  ))
                )}
                {pages > 1 && (
                  <nav className="event-pagination" aria-label="事件分页">
                    <Button
                      variant="tertiary"
                      size="sm"
                      isDisabled={currentPage === 0}
                      onPress={() => setPage(currentPage - 1)}
                    >
                      上一页
                    </Button>
                    <span>
                      {currentPage + 1} / {pages}
                    </span>
                    <Button
                      variant="tertiary"
                      size="sm"
                      isDisabled={currentPage === pages - 1}
                      onPress={() => setPage(currentPage + 1)}
                    >
                      下一页
                    </Button>
                  </nav>
                )}
              </div>
            )}
          </section>
        </>
      )}
      <Modal.Backdrop
        isOpen={detail !== null}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <Modal.Container size="sm" placement="center">
          <Modal.Dialog>
            <Modal.Header>
              <Modal.Heading>{detail?.title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="detail-message">{detail?.message}</p>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="tertiary" onPress={() => setDetail(null)}>
                关闭
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </main>
  );
}
