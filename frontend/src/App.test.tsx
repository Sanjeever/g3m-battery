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
      transport: 'receiver',
      charge: 'normal',
      error: '',
      detail: '',
      updated_at: 87400,
      last_valid: null,
    },
    segments: [],
    bands: [],
    events: [
      {
        kind: 'read',
        started_at: 5000,
        ended_at: 5100,
        message: '底层错误详情',
        start_percent: 0,
        end_percent: 0,
      },
    ],
    remaining: null,
    remaining_reason: 'reasonDrop',
    current_charging: null,
    last_charging: 1860,
    last_discharge: null,
    history_error: '',
  };
}

beforeEach(() => {
  callbacks.clear();
  getHistory.mockReset().mockResolvedValue(snapshot());
  refresh.mockReset().mockResolvedValue(undefined);
  window.go = {
    main: {
      App: {
        GetHistory: getHistory,
        RefreshBattery: refresh,
        GetLanguage: async () => ({ preference: 'auto', locale: 'zh-CN' }),
        SetLanguage: async (preference) => ({
          preference,
          locale: preference === 'auto' ? 'zh-CN' : preference,
        }),
      },
    },
  };
  window.runtime = {
    WindowIsMaximised: vi.fn(async () => false),
    WindowToggleMaximise: vi.fn(),
    WindowMinimise: vi.fn(),
    Quit: vi.fn(),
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
  it('keeps title bar gestures separate from navigation and window buttons', async () => {
    render(<App />);
    const maximize = await screen.findByRole('button', { name: '最大化' });
    fireEvent.doubleClick(screen.getByRole('tab', { name: '电量概览' }));
    fireEvent.doubleClick(screen.getByRole('button', { name: '立即刷新' }));
    expect(window.runtime.WindowToggleMaximise).not.toHaveBeenCalled();
    fireEvent.doubleClick(screen.getByText('G3M Battery'));
    fireEvent.click(maximize);
    expect(window.runtime.WindowToggleMaximise).toHaveBeenCalledTimes(2);
    vi.mocked(window.runtime.WindowIsMaximised).mockResolvedValue(true);
    fireEvent.resize(window);
    await screen.findByRole('button', { name: '还原' });
    fireEvent.click(screen.getByRole('button', { name: '最小化' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭窗口' }));
    expect(window.runtime.WindowMinimise).toHaveBeenCalledOnce();
    expect(window.runtime.Quit).toHaveBeenCalledOnce();
  });
  it('switches the rendered status and title only after saving a language', async () => {
    const save = vi.fn(window.go.main.App.SetLanguage);
    window.go.main.App.SetLanguage = save;
    render(<App />);
    await screen.findByText('暂无估算');
    fireEvent.keyDown(screen.getByRole('button', { name: '语言' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'English' }));
    await screen.findByText('No estimate');
    expect(save).toHaveBeenCalledWith('en');
    expect(document.title).toBe('G3M Pro Battery History');
    expect(screen.getByText(/2.4G receiver/).textContent).toContain('Not charging');
    save.mockRejectedValueOnce(new Error('Access denied'));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Language' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: '简体中文' }));
    await screen.findByText(/Access denied/);
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps unknown device states explicit and omits missing readings', async () => {
    const view = snapshot();
    view.current.charge = 'unknownCharge';
    view.current.transport = 'unknownTransport';
    getHistory.mockResolvedValue(view);
    render(<App />);
    expect((await screen.findByText(/未知连接/)).textContent).toContain('状态未知');
    getHistory.mockResolvedValue({
      ...view,
      current: { ...view.current, percent: -1, error: 'disconnected' },
    });
    await act(async () => {
      callbacks.get('history:changed')!();
    });
    expect(screen.getByText('设备断连')).toBeTruthy();
    expect(screen.queryByText('57')).toBeNull();
  });
  it('keeps estimate explanations and error details behind deliberate interactions', async () => {
    render(<App />);
    await screen.findByText('57');
    expect(screen.queryByText(/需要连续放电/)).toBeNull();
    expect(screen.queryByText('底层错误详情')).toBeNull();
    fireEvent.mouseDown(screen.getByRole('tab', { name: '设备事件' }), { button: 0 });
    expect(screen.queryByText('底层错误详情')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /读取失败/ }));
    expect(await screen.findByText('底层错误详情')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '在趋势图中查看' }));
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
    fireEvent.click(screen.getByRole('button', { name: '7 天' }));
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
    view.events = Array.from({ length: 13 }, (_, index) => ({
      kind: 'read',
      start_percent: 0,
      end_percent: 0,
      started_at: 5000 + index * 1000,
      ended_at: 5100 + index * 1000,
      message: `错误 ${index}`,
    }));
    getHistory.mockResolvedValue(view);
    render(<App />);
    await screen.findByText('57');
    fireEvent.mouseDown(screen.getByRole('tab', { name: '设备事件' }), { button: 0 });
    expect(screen.getAllByRole('button', { name: /读取失败/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    expect(screen.getByText('2 / 3')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /读取失败/ })[0]);
    await screen.findByRole('dialog');
    expect(screen.getByText(/错误 6/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: '关闭' })[0]);
  });

  it('surfaces bridge failures and allows retry', async () => {
    getHistory.mockRejectedValueOnce('历史读取失败');
    render(<App />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await screen.findByText('57');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '立即刷新' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });
});
