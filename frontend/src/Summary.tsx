import {
  BatteryMedium,
  BatteryCharging,
  BatteryLow,
  Clock3,
  Info,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { dateTime, duration, type HistoryView } from './api';
import { Hint } from './Preferences';

function Metric({
  icon: Icon,
  title,
  tip,
  children,
}: {
  icon: LucideIcon;
  title: string;
  tip?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="metric">
      <div className="label">
        <Icon size={16} />
        {title}
        {tip && (
          <Hint text={tip}>
            <button aria-label={title}>
              <Info size={13} />
            </button>
          </Hint>
        )}
      </div>
      <div className="number">{children}</div>
    </div>
  );
}

function TimeValue({ seconds, empty }: { seconds: number | null; empty?: string }) {
  const { t } = useTranslation();
  if (seconds === null || seconds < 60)
    return (
      <span className="placeholder">
        {seconds === null ? (empty ?? t('noRecord')) : duration(seconds)}
      </span>
    );
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor(seconds / 60) % 60;
  return (
    <>
      {hours > 0 && (
        <>
          {hours}
          <small>{t('hour')}</small>
        </>
      )}
      {minutes > 0 && (
        <>
          {minutes}
          <small>{t('minute')}</small>
        </>
      )}
    </>
  );
}

export default function Summary({ view }: { view: HistoryView }) {
  const { t } = useTranslation(['common', 'backend']);
  const { current, remaining_reason: reason } = view;
  const healthy = !current.error && current.percent >= 0;
  const last = current.last_valid;
  return (
    <div className="metrics">
      <Metric
        icon={BatteryMedium}
        title={t('current')}
        tip={
          !healthy && last
            ? t('lastValid', { percent: last.percent, time: dateTime(last.at) })
            : undefined
        }
      >
        {healthy ? (
          <>
            {current.percent}
            <span>%</span>
            <div
              className={
                'gauge ' +
                (current.charge === 'charging' ? 'charging' : current.percent < 20 ? 'low' : '')
              }
              aria-hidden="true"
            >
              {Array.from({ length: 18 }, (_, i) => (
                <i key={i} className={i < Math.round(current.percent * 0.18) ? 'filled' : ''} />
              ))}
            </div>
          </>
        ) : (
          '—'
        )}
      </Metric>
      <Metric icon={Clock3} title={t('estimate')} tip={reason ? t(reason) : t('estimateTip')}>
        <TimeValue seconds={view.remaining} empty={t('backend:noEstimate')} />
      </Metric>
      <Metric icon={BatteryCharging} title={t('lastCharge')}>
        <TimeValue seconds={view.last_charging} />
      </Metric>
      <Metric icon={BatteryLow} title={t('lastDischarge')} tip={t('dischargeTip')}>
        <TimeValue seconds={view.last_discharge} />
      </Metric>
    </div>
  );
}
