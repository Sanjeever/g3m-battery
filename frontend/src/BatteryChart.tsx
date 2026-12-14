import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as echarts from 'echarts/core';
import { LineChart, type LineSeriesOption } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import {
  dateTime,
  duration,
  type HistoryView,
  type HistoryEvent,
  type HistoryPoint,
  type HistoryBand,
} from './api';

echarts.use([LineChart, GridComponent, SVGRenderer]);
type Kind = HistoryBand['kind'];
const kinds: Kind[] = ['active', 'charge', 'gap', 'incident', 'other'];
const left = 44,
  right = 19;

export function pointAt(view: HistoryView, at: number) {
  const segment = view.segments.find(
    (points) => points.length && points[0].at <= at && points[points.length - 1].at >= at,
  );
  if (!segment) return;
  let lo = 0,
    hi = segment.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segment[mid].at < at) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && at - segment[lo - 1].at <= segment[lo].at - at ? segment[lo - 1] : segment[lo];
}

function plotLines(segments: HistoryPoint[][], color: (name: string) => string, dark: boolean) {
  const lines: LineSeriesOption[] = [];
  function line(points: HistoryPoint[], kind: Kind) {
    const ink = color(kind);
    lines.push({
      type: 'line',
      data: points.map((p) => [p.at, p.percent]),
      symbol: 'circle',
      symbolSize: 6,
      showSymbol: points.length === 1,
      silent: true,
      clip: false,
      itemStyle: { color: ink },
      lineStyle: { color: ink, width: 2.1, join: 'round', cap: 'round' },
      areaStyle: {
        opacity: 1,
        origin: 0,
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: ink + (dark ? '40' : '22') },
          { offset: 1, color: ink + '02' },
        ]),
      },
    });
  }
  for (const points of segments) {
    if (!points.length) continue;
    let start = 0;
    for (let i = 1; i < points.length - 1; i++) {
      if (points[i].charge !== points[start].charge) {
        line(points.slice(start, i + 1), pointKind(points[start]));
        start = i;
      }
    }
    line(points.slice(start), pointKind(points[start]));
  }
  return lines;
}
function pointKind(p: HistoryPoint) {
  return p.charge === 'charging' ? 'charge' : p.charge === 'normal' ? 'active' : 'other';
}

function renderChart(chart: echarts.ECharts, el: HTMLDivElement, view: HistoryView, dark: boolean) {
  const day = view.to - view.from === 86400;
  const palette = getComputedStyle(document.documentElement);
  const color = (key: string) => palette.getPropertyValue('--' + key).trim();
  const narrow = el.clientWidth < 500;
  const fontFamily = 'Geist Mono, Microsoft YaHei, sans-serif';
  const axisLabel = { color: color('muted'), fontSize: narrow ? 10 : 11, fontFamily };
  const axis = { type: 'value', axisLine: { show: false }, axisTick: { show: false } };
  chart.setOption(
    {
      animation: false,
      grid: { left, right, top: 12, bottom: 44, outerBoundsMode: 'none' },
      xAxis: {
        ...axis,
        min: view.from,
        max: view.to,
        interval: day ? (narrow ? 21600 : 10800) : 86400,
        splitLine: { show: false },
        axisLabel: {
          ...axisLabel,
          margin: 26,
          hideOverlap: true,
          formatter: (value: number, index: number) =>
            !day && narrow && ![0, 2, 5, 7].includes(index)
              ? ''
              : dateTime(value, day ? 'time' : 'day'),
        },
      },
      yAxis: {
        ...axis,
        min: 0,
        max: 100,
        interval: el.clientHeight < 185 ? 50 : 25,
        axisLabel: { ...axisLabel, margin: 12, formatter: '{value}%' },
        splitLine: { lineStyle: { color: color('border'), type: [3, 3] } },
      },
      series: plotLines(view.segments, color, dark),
    },
    { notMerge: true },
  );
}

type Props = { view: HistoryView; visible: boolean; dark: boolean; selected?: HistoryEvent };
export default function BatteryChart({ view, visible, dark, selected }: Props) {
  const { t, i18n } = useTranslation(['common', 'backend']);
  const host = useRef<HTMLDivElement>(null);
  const graph = useRef<echarts.ECharts | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const { from, to, bands, segments } = view;
  const last = segments.at(-1)?.at(-1);
  const span = to - from;
  const percent = (seconds: number) => (seconds / span) * 100 + '%';
  const position = (at: number) => percent(at - from);
  const at = cursor === null ? null : Math.max(from, Math.min(cursor, to));
  const point = at === null ? undefined : pointAt(view, at);
  const kind = point
    ? pointKind(point)
    : (bands.find((b) => at !== null && b.from <= at && (at < b.to || (at === to && b.to === to)))
        ?.kind ?? 'gap');
  const label = point ? t(`backend:${point.charge}`) : t(kind);
  const sums = { active: 0, charge: 0, incident: 0, gap: 0, other: 0 };
  for (const b of bands) sums[b.kind] += b.to - b.from;
  useEffect(() => {
    const el = host.current;
    if (!el || !visible) return;
    const chart = echarts.init(el, undefined, { renderer: 'svg' });
    graph.current = chart;
    return () => {
      graph.current = null;
      chart.dispose();
    };
  }, [visible]);
  useEffect(() => {
    const el = host.current,
      chart = graph.current;
    if (!visible || !el || !chart) return;
    const draw = () => renderChart(chart, el, view, dark);
    draw();
    const resize = new ResizeObserver(() => {
      if (el.clientWidth === chart.getWidth() && el.clientHeight === chart.getHeight()) return;
      chart.resize({ width: el.clientWidth, height: el.clientHeight });
      draw();
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, [view, dark, visible, i18n.language]);
  function inspect(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setCursor(Math.round(from + ((e.clientX - box.left) / box.width) * span));
  }
  return (
    <div className="trend">
      <div className="plot">
        <div className="canvas" ref={host} aria-hidden="true" />
        {!last && <p className="chart-empty">{t('empty')}</p>}
        <div
          className="target"
          style={{ left, right }}
          role="slider"
          tabIndex={0}
          aria-label={t('inspect')}
          aria-valuemin={from}
          aria-valuemax={to}
          aria-valuenow={at ?? to}
          aria-valuetext={
            dateTime(at ?? to) +
            ' ' +
            (point ? point.percent + '%' : at === null && last ? last.percent + '%' : label)
          }
          onPointerMove={inspect}
          onPointerDown={inspect}
          onPointerLeave={() => setCursor(null)}
          onBlur={() => setCursor(null)}
          onKeyDown={(e) => {
            const step = span === 86400 ? 900 : 7200;
            if (e.key === 'ArrowLeft') setCursor(Math.max(from, (at ?? to) - step));
            if (e.key === 'ArrowRight') setCursor(Math.min(to, (at ?? to) + step));
            if (e.key === 'Escape') setCursor(null);
            if (e.key === 'Home') setCursor(from);
            if (e.key === 'End') setCursor(to);
          }}
        >
          {last &&
            bands
              .filter((b) => b.kind === 'gap' || b.kind === 'incident')
              .map((b) => (
                <div
                  key={b.from}
                  className={'band ' + b.kind}
                  style={{ left: position(b.from), width: percent(b.to - b.from) }}
                />
              ))}
          {selected && (
            <div
              className="selection"
              style={{
                left: position(Math.max(from, selected.started_at)),
                right: percent(to - Math.min(to, selected.ended_at || to)),
              }}
            />
          )}
          {last && (
            <i
              className="dot current"
              style={{
                left: position(last.at),
                top: 100 - last.percent + '%',
                background: 'var(--' + pointKind(last) + ')',
              }}
            />
          )}
          <div className="timeline">
            {bands.map((b) => (
              <div
                key={b.from}
                style={{
                  left: position(b.from),
                  width: percent(b.to - b.from),
                  background: 'var(--' + b.kind + ')',
                }}
              />
            ))}
          </div>
          {at !== null && (
            <div className="cross" style={{ left: position(at) }}>
              {point && (
                <i
                  className="dot"
                  style={{ top: 100 - point.percent + '%', background: 'var(--' + kind + ')' }}
                />
              )}
              <div className={'floating ' + (at > from + span / 2 ? 'flip' : '')}>
                <time>{dateTime(point?.at ?? at)}</time>
                <div>
                  <i style={{ background: 'var(--' + kind + ')' }} />
                  {label}
                  {point && <strong>{point.percent}%</strong>}
                </div>
                {point && <span>{t(`backend:${point.transport}`)}</span>}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="breakdown">
        {kinds
          .filter((k) => k !== 'other' || sums.other > 0)
          .map((k) => (
            <div key={k} className={at !== null && kind === k ? 'lit' : ''}>
              <span>
                <i style={{ background: 'var(--' + k + ')' }} />
                {t(k)}
              </span>
              <b>{duration(sums[k])}</b>
            </div>
          ))}
      </div>
    </div>
  );
}
