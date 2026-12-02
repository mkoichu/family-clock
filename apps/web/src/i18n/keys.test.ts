import { expect, it } from 'vitest';
import en from './en.json';
import ru from './ru.json';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

it('ru.json and en.json have identical key sets', () => {
  expect(keys(ru).sort()).toEqual(keys(en).sort());
});

it('no translation is empty', () => {
  const values = (o: object): string[] =>
    Object.values(o).flatMap((v) => (typeof v === 'object' ? values(v) : [v as string]));
  for (const v of [...values(ru), ...values(en)]) expect(v.trim()).not.toBe('');
});
