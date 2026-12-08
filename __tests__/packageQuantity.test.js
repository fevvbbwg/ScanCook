import { effectiveUnit, packageFields } from '../src/utils/packageQuantity';

test('uses the confirmed package amount for shopping unit matching', () => {
  const bottle = { unit: '병', contentAmount: '500', contentUnit: 'ml' };
  expect(effectiveUnit(bottle)).toBe('ml');
  expect(packageFields(bottle, 2)).toEqual({ contentAmount: 500, contentUnit: 'ml' });
  expect(effectiveUnit({ unit: '병' })).toBe('병');
});

test('rejects invalid or excessive package amounts before saving', () => {
  expect(() => packageFields({ unit: '병', contentAmount: '1.5', contentUnit: 'ml' }, 1)).toThrow();
  expect(() => packageFields({ unit: '병', contentAmount: '60000', contentUnit: 'ml' }, 2)).toThrow();
});
