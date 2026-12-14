import { describe, expect, it } from 'vitest';
import { pointAt } from './BatteryChart';
import type { HistoryView } from './api';

describe('chart hover', () => {
  const view = {
    segments: [
      [
        { at: 100, percent: 80 },
        { at: 200, percent: 79 },
      ],
      [
        { at: 500, percent: 70 },
        { at: 600, percent: 69 },
      ],
    ],
  } as HistoryView;

  it('shows no record inside an unobserved interval', () => {
    expect(pointAt(view, 350)).toBeUndefined();
    expect(pointAt(view, 50)).toBeUndefined();
    expect(pointAt(view, 650)).toBeUndefined();
  });

  it('finds the closest sample only within a continuous segment', () => {
    expect(pointAt(view, 175)?.percent).toBe(79);
    expect(pointAt(view, 510)?.percent).toBe(70);
  });
});
