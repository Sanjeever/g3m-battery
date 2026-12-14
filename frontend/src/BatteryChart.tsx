import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkAreaComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { dateTime, type HistoryEvent, type HistoryView } from './api';

echarts.use([LineChart, GridComponent, TooltipComponent, MarkAreaComponent, CanvasRenderer]);

export function pointAt(view: HistoryView, at: number) {
  const segment = view.segments.find(
    (points) => points.length > 0 && at >= points[0].at && at <= points[points.length - 1].at,
  );
  return segment?.reduce((nearest, point) =>
    Math.abs(point.at - at) < Math.abs(nearest.at - at) ? point : nearest,
  );
}

export default function BatteryChart({
  view,
  visible,
  selected,
}: {
  view: HistoryView;
  visible: boolean;
  selected: HistoryEvent | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const model = useRef({ view, selected });
  model.current = { view, selected };
  const redraw = useRef<(() => void) | null>(null);
  const empty = view.segments.length === 0;

  useEffect(() => {
    if (!host.current || !visible) return;
    const chart = echarts.init(host.current);
    let pointerAt = model.current.view.from;
    const palette = () => {
      const dark = document.documentElement.classList.contains('dark');
      return {
        ink: dark ? '#9da5b0' : '#7b8490',
        grid: dark ? '#30353b' : '#e9edf0',
        line: dark ? '#83adff' : '#386ee8',
        surface: dark ? '#252b32' : '#ffffff',
        text: dark ? '#e8edf3' : '#27313b',
        charging: dark ? 'rgba(88,173,140,.12)' : 'rgba(53,151,112,.07)',
        incident: dark ? '#b97665' : '#cf8a79',
        gap: dark ? '#454c54' : '#dbe0e5',
      };
    };
    function draw() {
      const { view, selected } = model.current;
      const colors = palette();
      const areas = view.bands
        .filter((band) => band.kind === 'charging')
        .map((band) => [{ xAxis: band.from * 1000 }, { xAxis: band.to * 1000 }]);
      const highlights = selected
        ? [
            [
              { xAxis: Math.max(selected.started_at, view.from) * 1000 },
              { xAxis: Math.min(selected.ended_at || view.to, view.to) * 1000 },
            ],
          ]
        : [];
      chart.setOption(
        {
          animation: false,
          textStyle: { fontFamily: 'Microsoft YaHei, sans-serif' },
          grid: [
            { left: 43, right: 14, top: 10, bottom: 44 },
            { left: 43, right: 14, height: 5, bottom: 32 },
          ],
          xAxis: [
            {
              type: 'time',
              min: view.from * 1000,
              max: view.to * 1000,
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: colors.ink, fontSize: 11, hideOverlap: true, margin: 22 },
              splitLine: { show: false },
              axisPointer: { show: true, snap: false, label: { show: false } },
            },
            { type: 'time', gridIndex: 1, min: view.from * 1000, max: view.to * 1000, show: false },
          ],
          yAxis: [
            {
              type: 'value',
              min: 0,
              max: 100,
              interval: host.current!.clientHeight < 180 ? 50 : 25,
              axisLabel: { formatter: '{value}%', color: colors.ink, fontSize: 11 },
              splitLine: { lineStyle: { color: colors.grid } },
              axisPointer: { show: false },
            },
            { type: 'value', gridIndex: 1, min: 0, max: 1, show: false },
          ],
          tooltip: {
            trigger: 'axis',
            triggerOn: 'none',
            confine: true,
            backgroundColor: colors.surface,
            borderColor: colors.grid,
            padding: [11, 14],
            textStyle: { color: colors.text, fontSize: 12 },
            formatter: () => {
              const point = pointAt(view, pointerAt);
              const box = document.createElement('div');
              const time = document.createElement('div');
              time.textContent = dateTime(point?.at ?? pointerAt);
              time.style.cssText = 'font-size:11px;opacity:.65;margin-bottom:5px';
              box.append(time);
              const value = document.createElement('div');
              value.textContent = point ? `${point.percent}% · ${point.transport}` : '无记录';
              value.style.fontWeight = '600';
              box.append(value);
              if (point) {
                const status = document.createElement('div');
                status.textContent = point.charge === '普通状态' ? '未充电' : point.charge;
                box.append(status);
              }
              return box;
            },
          },
          series: [
            {
              type: 'line',
              data: [],
              markArea: { silent: true, itemStyle: { color: colors.charging }, data: areas },
            },
            ...view.segments.map((points, index) => ({
              id: `segment-${index}`,
              type: 'line',
              data: points.map((point) => [point.at * 1000, point.percent]),
              smooth: false,
              connectNulls: false,
              showSymbol: points.length === 1,
              symbol: 'circle',
              symbolSize: 5,
              lineStyle: { width: 2, color: colors.line },
              itemStyle: { color: colors.line },
              emphasis: { scale: true },
            })),
            {
              type: 'line',
              data: [],
              z: 0,
              markArea: {
                silent: true,
                itemStyle: { color: colors.line, opacity: 0.1 },
                data: highlights,
              },
            },
            {
              type: 'line',
              xAxisIndex: 1,
              yAxisIndex: 1,
              data: [],
              markArea: {
                silent: true,
                data: view.bands
                  .filter((band) => band.kind !== 'charging')
                  .map((band) => [
                    {
                      xAxis: band.from * 1000,
                      itemStyle: { color: band.kind === 'incident' ? colors.incident : colors.gap },
                    },
                    { xAxis: band.to * 1000 },
                  ]),
              },
            },
          ],
        },
        { notMerge: true },
      );
    }
    chart.getZr().on('mousemove', (event) => {
      const position = [event.offsetX, event.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, position)) {
        chart.dispatchAction({ type: 'hideTip' });
        return;
      }
      const coordinates = chart.convertFromPixel({ gridIndex: 0 }, position);
      if (Array.isArray(coordinates)) {
        pointerAt = coordinates[0] / 1000;
        chart.dispatchAction({ type: 'showTip', x: event.offsetX, y: event.offsetY });
      }
    });
    chart.getZr().on('globalout', () => chart.dispatchAction({ type: 'hideTip' }));
    draw();
    redraw.current = draw;
    const resize = new ResizeObserver(() => {
      chart.resize();
      draw();
    });
    resize.observe(host.current);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      redraw.current = null;
      resize.disconnect();
      theme.disconnect();
      chart.dispose();
    };
  }, [visible]);
  useEffect(() => {
    redraw.current?.();
  }, [view, selected]);

  return (
    <div className="chart-container">
      <div
        ref={host}
        className="battery-chart"
        role="img"
        aria-label={`最近${view.to - view.from === 86400 ? '24 小时' : '7 天'}电量曲线，未观测区间断开`}
      />
      {empty && <div className="chart-empty">此时间段暂无记录</div>}
    </div>
  );
}
