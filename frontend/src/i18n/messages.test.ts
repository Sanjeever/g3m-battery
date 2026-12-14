import { expect, it } from 'vitest';
import en from './locales/en/common.json';
import zh from './locales/zh-CN/common.json';
import i18n from './index';

it('keeps language keys, interpolation and window titles in sync', async () => {
  expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    const tokens = (s: string) => s.match(/{{\w+}}/g)?.sort() ?? [];
    expect(tokens(zh[key]), key).toEqual(tokens(en[key]));
    expect(zh[key].trim()).not.toBe('');
  }
  await i18n.changeLanguage('zh-CN');
  expect(document.title).toBe('G3M Pro 电量历史');
  await i18n.changeLanguage('en');
  expect(document.documentElement.lang).toBe('en');
  expect(document.title).toBe('G3M Pro Battery History');
});
