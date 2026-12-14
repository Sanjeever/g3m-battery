import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import type { HistoryView } from './api';

vi.mock('./BatteryChart', () => ({
  default: ({ visible, selected }: { visible: boolean; selected: unknown }) => (
    <div data-testid="chart" data-visible={visible} data-selected={Boolean(selected)} />
  ),
}));

const callbacks = new Map<string, (...args: any[]) => void>();
const getHistory = vi.fn<(hours: number) => Promise<HistoryView>>();
const refresh = vi.fn<() => Promise<void>>();

function snapshot(percent = 57): HistoryView {
  return {
    from: 1000,
    to: 87400,
    current: {
      percent,
      transport: '2.4G 接收器',
      charge: '普通状态',
      error: '',
      detail: '',
      updated_at: 87400,
      last_valid: null,
    },
    segments: [],
    bands: [],
    events: [{ kind: '读取失败', started_at: 5000, ended_at: 5100, message: '底层错误详情' }],
    remaining: '暂无估算',
    remaining_reason: '需要连续 30 分钟且下降至少 2%',
    current_charging: '',
    last_charging: '31 分钟',
    last_discharge: '暂无记录',
    history_error: '',
  };
}

beforeEach(() => {
  callbacks.clear();
  getHistory.mockReset().mockResolvedValue(snapshot());
  refresh.mockReset().mockResolvedValue(undefined);
  window.go = { main: { App: { GetHistory: getHistory, RefreshBattery: refresh } } };
  window.runtime = {
    EventsOn: (name, callback) => {
      callbacks.set(name, callback);
      return () => {
        callbacks.delete(name);
      };
    },
  };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('history window', () => {
  it('keeps estimate explanations and error details behind deliberate interactions', async () => {
    render(<App />);
    await screen.findByText('57');
    expect(screen.queryByText('需要连续 30 分钟且下降至少 2%')).toBeNull();
    expect(screen.queryByText('底层错误详情')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '设备事件 1' }));
    expect(screen.queryByText('底层错误详情')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /读取失败/ }));
    expect(screen.getByTestId('chart').getAttribute('data-selected')).toBe('true');
    await act(async () => {
      callbacks.get('history:changed')!();
    });
    expect(screen.getByTestId('chart').getAttribute('data-selected')).toBe('true');
  });

  it('ignores an older request after changing the range', async () => {
    let finishOld!: (view: HistoryView) => void;
    getHistory.mockImplementation((hours) =>
      hours === 24
        ? new Promise((resolve) => {
            finishOld = resolve;
          })
        : Promise.resolve(snapshot(80)),
    );
    getHistory.mockResolvedValueOnce(snapshot());
    render(<App />);
    await screen.findByText('57');
    await act(async () => {
      callbacks.get('history:changed')!();
    });
    fireEvent.click(screen.getByRole('tab', { name: '7 天' }));
    await screen.findByText('80');
    await act(async () => {
      finishOld(snapshot(20));
    });
    expect(screen.queryByText('20')).toBeNull();
    expect(screen.getByText('80')).toBeTruthy();
    expect(getHistory).toHaveBeenLastCalledWith(168);
  });

  it('pauses the chart when hidden and loads fresh data when shown', async () => {
    render(<App />);
    await screen.findByText('57');
    act(() => {
      callbacks.get('history:visibility')!(false);
    });
    expect(screen.getByTestId('chart').getAttribute('data-visible')).toBe('false');
    getHistory.mockResolvedValue(snapshot(56));
    await act(async () => {
      callbacks.get('history:visibility')!(true);
    });
    await screen.findByText('56');
    expect(screen.getByTestId('chart').getAttribute('data-visible')).toBe('true');
  });

  it('paginates events and opens details without growing the event list', async () => {
    const view = snapshot();
    view.events = Array.from({ length: 5 }, (_, index) => ({
      kind: '读取失败',
      started_at: 5000 + index * 1000,
      ended_at: 5100 + index * 1000,
      message: `错误 ${index}`,
    }));
    getHistory.mockResolvedValue(view);
    render(<App />);
    await screen.findByText('57');
    fireEvent.click(screen.getByRole('button', { name: '设备事件 5' }));
    expect(screen.getAllByRole('button', { name: /读取失败/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    expect(screen.getByText('2 / 3')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: '详情' })[0]);
    await screen.findByRole('dialog');
    expect(screen.getByText(/错误 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
  });

  it('surfaces bridge failures and allows retry', async () => {
    getHistory.mockRejectedValueOnce('历史读取失败');
    render(<App />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await screen.findByText('57');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '刷新电量' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });
});
