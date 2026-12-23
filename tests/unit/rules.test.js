const { describe, test, expect } = require('@jest/globals');
const { calcReadyHours, validateOrder } = require('../../src/rules');

describe('Срок изготовления', () => {
  test.each([
    ['standard', 720],
    ['urgent', 336]
  ])('%s → %i ч', (level, hours) => {
    expect(calcReadyHours(level)).toBe(hours);
  });

  test('express → 168 ч', () => {
    expect(calcReadyHours('express')).toBe(168);
  });

  test('отклоняет неизвестную срочность', () => {
    expect(() => calcReadyHours('toString')).toThrow(RangeError);
  });
});

describe('Проверка заказа', () => {
  const valid = { client: 'Тест Клиент', item: 'Шкаф', modules: 3, urgency: 'standard' };
  test('принимает корректные поля', () => expect(validateOrder(valid)).toEqual([]));
  test('перечисляет ошибки отсутствующих полей', () => expect(validateOrder(null)).toHaveLength(4));
  test.each([0, -3, 1.5, '2', 2147483648])('отклоняет число модулей %p', modules => {
    expect(validateOrder({ ...valid, modules })).toHaveLength(1);
  });
});
