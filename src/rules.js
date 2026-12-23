const READY_HOURS = Object.freeze({ standard: 720, urgent: 336, express: 168 });

function calcReadyHours(urgency) {
  if (typeof urgency !== 'string' || !Object.hasOwn(READY_HOURS, urgency)) {
    throw new RangeError('Неизвестная срочность');
  }
  return READY_HOURS[urgency];
}

function validateOrder(body) {
  const { client, item, modules, urgency } = body ?? {};
  const errors = [];
  if (typeof client !== 'string' || client.trim().length < 2) {
    errors.push('client: укажите имя заказчика, минимум 2 символа');
  }
  if (typeof item !== 'string' || item.trim().length < 2) {
    errors.push('item: укажите изделие, минимум 2 символа');
  }
  if (!Number.isInteger(modules) || modules < 1 || modules > 2147483647) {
    errors.push('modules: требуется целое число от 1 до 2147483647');
  }
  if (typeof urgency !== 'string' || !Object.hasOwn(READY_HOURS, urgency)) {
    errors.push('urgency: допустимо ' + Object.keys(READY_HOURS).join(', '));
  }
  return errors;
}

module.exports = { calcReadyHours, validateOrder };
