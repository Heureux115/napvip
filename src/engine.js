export const DAY = 86400000;
export const WEEK = DAY * 7;
export const STORAGE_KEY = 'luot.parking.v1';
export const MAX_MONEY = 1000000000;
const eventTypes = ['setup', 'usage', 'topup', 'confirm', 'settings'];
const integer = (value, min, max) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function weekStart(time) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  return date.getTime();
}
function nextWeek(time) {
  const date = new Date(weekStart(time));
  date.setDate(date.getDate() + 7);
  return date.getTime();
}
export function validateSettings(input, now = Date.now()) {
  const errors = {};
  for (const [key, label, max] of [['balance', 'Số dư', MAX_MONEY], ['fee', 'Phí mỗi lượt', 1000000], ['frequency', 'Tần suất', 1000], ['reserve', 'Ngưỡng dự phòng', 1000]]) {
    if (input[key] === '' || input[key] == null || !integer(Number(input[key]), 0, max)) errors[key] = label + ' phải là số nguyên từ 0 đến ' + max.toLocaleString('vi-VN') + '.';
  }
  if (!integer(Number(input.confirmedAt), now - 3650 * DAY, now)) errors.confirmedAt = 'Chọn thời điểm trong 10 năm gần đây, không ở tương lai.';
  return errors;
}
function event(type, detail, now, extra = {}) {
  return { id: crypto.randomUUID(), type, detail, at: now, ...extra };
}
export function createState(input, now = Date.now()) {
  const errors = validateSettings(input, now);
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
  return {
    version: 1, balance: Number(input.balance), fee: Number(input.fee), frequency: Number(input.frequency), reserve: Number(input.reserve),
    anchorAt: Number(input.confirmedAt), confirmedAt: Number(input.confirmedAt), updatedAt: now,
    isDemo: false, actualWeeks: {}, history: [event('setup', 'Thiết lập thẻ gửi xe', now, { amount: Number(input.balance) })],
  };
}
export function isValidState(state, now = Date.now()) {
  if (!state || state.version !== 1 || typeof state.isDemo !== 'boolean') return false;
  if (!integer(state.balance, 0, MAX_MONEY) || !integer(state.fee, 0, 1000000) || !integer(state.frequency, 0, 1000) || !integer(state.reserve, 0, 1000)) return false;
  if (!integer(state.confirmedAt, now - 3650 * DAY, now) || !integer(state.anchorAt, state.confirmedAt, now) || !integer(state.updatedAt, state.anchorAt, now)) return false;
  if (!state.actualWeeks || Array.isArray(state.actualWeeks) || typeof state.actualWeeks !== 'object' || Object.keys(state.actualWeeks).length > 530) return false;
  for (const [key, record] of Object.entries(state.actualWeeks)) {
    if (!record || !integer(record.count, 0, 10000) || !integer(record.at, state.anchorAt, now) || String(weekStart(record.at)) !== key) return false;
  }
  return Array.isArray(state.history) && state.history.length <= 100 && state.history.every(item => item && typeof item.id === 'string' && item.id.length <= 100 && eventTypes.includes(item.type) && typeof item.detail === 'string' && item.detail.length <= 300 && integer(item.at, state.confirmedAt - 3650 * DAY, now) && (item.amount == null || integer(item.amount, 0, MAX_MONEY)));
}
export function forecast(state, now = Date.now()) {
  if (!isValidState(state, now)) throw new Error('Dữ liệu thẻ không hợp lệ. Vui lòng thiết lập lại.');
  let actualTrips = 0;
  let fractionalTrips = 0;
  let cursor = state.anchorAt;
  let lastWeek = null;
  while (cursor < now) {
    const key = String(weekStart(cursor));
    const end = Math.min(nextWeek(cursor), now);
    const actual = state.actualWeeks[key];
    if (actual && actual.at <= now) {
      actualTrips += actual.count;
      fractionalTrips += Math.max(0, end - Math.max(cursor, actual.at)) / WEEK * state.frequency;
    } else fractionalTrips += (end - cursor) / WEEK * state.frequency;
    lastWeek = key;
    cursor = end;
  }
  const currentKey = String(weekStart(now));
  if (lastWeek !== currentKey) actualTrips += state.actualWeeks[currentKey]?.count || 0;
  const estimatedTrips = Math.floor(fractionalTrips + 1e-9);
  const balance = Math.max(0, state.balance - (estimatedTrips + actualTrips) * state.fee);
  const remaining = state.fee === 0 ? null : Math.floor(balance / state.fee);
  const days = remaining === null || state.frequency === 0 ? null : remaining * 7 / state.frequency;
  const prepareDays = remaining === null ? null : remaining <= state.reserve ? 0 : state.frequency === 0 ? null : (remaining - state.reserve) * 7 / state.frequency;
  const status = remaining === null ? 'free' : remaining === 0 ? 'empty' : remaining <= state.reserve ? 'low' : remaining <= state.reserve + Math.max(1, Math.ceil(state.frequency / 7)) ? 'near' : 'safe';
  return { balance, remaining, days, prepareDays, status, estimatedTrips, actualTrips,
    currentActual: state.actualWeeks[currentKey]?.count ?? 0,
    currentActualAt: state.actualWeeks[currentKey]?.at ?? null,
    periodStart: Math.max(weekStart(now), state.anchorAt) };
}
function log(state, item, now) { return { ...state, updatedAt: now, history: [item, ...state.history].slice(0, 100) }; }
function rebase(state, balance, now) { return { ...state, balance, anchorAt: now, actualWeeks: {} }; }
export function updateState(state, action, now = Date.now()) {
  const current = forecast(state, now);
  switch (action.type) {
    case 'usage': {
      const count = Number(action.count);
      if (action.count === '' || !integer(count, 0, 10000)) throw new Error('Tổng lượt thực tế phải là số nguyên từ 0 đến 10.000.');
      const chosenWeek = action.week == null ? weekStart(now) : Number(action.week);
      if (!integer(chosenWeek, weekStart(state.anchorAt), weekStart(now)) || weekStart(chosenWeek) !== chosenWeek) throw new Error('Khoảng theo dõi không hợp lệ.');
      const throughAt = Math.min(now, nextWeek(chosenWeek) - 1);
      const actualWeeks = { ...state.actualWeeks, [String(chosenWeek)]: { count, at: throughAt } };
      return log({ ...state, actualWeeks }, event('usage', 'Xác nhận tổng ' + count + ' lượt trong khoảng theo dõi', now), now);
    }
    case 'topup': {
      const amount = Number(action.amount);
      if (!integer(amount, 1, MAX_MONEY) || amount + current.balance > MAX_MONEY) throw new Error('Nhập số tiền nạp lớn hơn 0; tổng số dư tối đa 1 tỷ đồng.');
      return log(rebase(state, current.balance + amount, now), event('topup', 'Ghi nhận nạp thêm tiền', now, { amount }), now);
    }
    case 'confirm': {
      const balance = Number(action.balance);
      if (action.balance === '' || !integer(balance, 0, MAX_MONEY)) throw new Error('Số dư xác nhận phải là số nguyên từ 0 đến 1 tỷ đồng.');
      return log({ ...rebase(state, balance, now), confirmedAt: now, isDemo: false }, event('confirm', 'Xác nhận lại số dư thực tế', now, { amount: balance }), now);
    }
    case 'settings': {
      const input = { ...state, ...action.settings };
      const errors = validateSettings(input, now);
      if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
      const changedRate = Number(input.fee) !== state.fee || Number(input.frequency) !== state.frequency;
      const next = changedRate ? rebase(state, current.balance, now) : { ...state };
      return log({ ...next, fee: Number(input.fee), frequency: Number(input.frequency), reserve: Number(input.reserve) }, event('settings', changedRate ? 'Đổi phí / tần suất, bắt đầu khoảng theo dõi mới' : 'Điều chỉnh ngưỡng dự phòng', now), now);
    }
    default: throw new Error('Thao tác chưa được hỗ trợ.');
  }
}
export function demoState(now = Date.now(), scenario = 'safe') {
  const balance = scenario === 'low' ? 6000 : scenario === 'empty' ? 0 : 30000;
  return { ...createState({ balance, fee: 3000, frequency: 7, reserve: 2, confirmedAt: now }, now), isDemo: true };
}
