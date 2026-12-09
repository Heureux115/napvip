import { DAY, createState, demoState, forecast, updateState, validateSettings, STORAGE_KEY, weekStart } from './engine.js';
import { loadState, saveState, clearState } from './storage.js';

const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
let storage;
try { storage = window.localStorage; } catch { storage = null; }
const loaded = loadState(storage);
let state = loaded.state;
let storageError = loaded.error;
let mode = 'usage';
let usageMode = 'add';
let usageWeek = null;
let dirty = false;
let lastForecastSignature = '';
let toastTimer;
let returnFocus;
let modalName = null;
const money = value => new Intl.NumberFormat('vi-VN').format(Math.round(value)) + 'đ';
const num = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
const stamp = value => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const dateOnly = value => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(value));
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const paths = {
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2"/><path d="M3 7h17v10h-6a3 3 0 0 1 0-6h6"/><path d="M15 14h1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  alert: '<path d="m10.3 4-8 14a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  leaf: '<path d="M20 3c0 12-4 18-11 18a6 6 0 0 1-6-6C3 8 11 3 20 3Z"/><path d="m5 19 9-9"/>',
};
const icon = (name, cls = '') => '<svg class="icon ' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.info) + '</svg>';
const button = (label, action, variant = 'primary', glyph = '') => '<button type="button" class="button ' + variant + '" data-action="' + action + '">' + (glyph ? icon(glyph) : '') + label + '</button>';

function notify(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4500);
}
function persist(next, message) {
  state = next;
  dirty = false;
  usageWeek = null;
  storageError = saveState(storage, state);
  closeModal();
  render();
  notify(storageError ? 'Đã cập nhật trong phiên này. Chưa lưu được trên trình duyệt.' : message);
}
function localInput(time) {
  const date = new Date(time - new Date(time).getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 16);
}
function field(name, label, value, unit, help = '', max = 1000000000) {
  return '<div class="field"><label for="' + name + '">' + label + '</label><div class="input-wrap"><input id="' + name + '" name="' + name + '" type="number" inputmode="numeric" min="0" max="' + max + '" step="1" required value="' + esc(value) + '" aria-describedby="' + name + '-help ' + name + '-error"><span>' + unit + '</span></div>' +
    '<p class="field-help" id="' + name + '-help">' + help + '</p><p class="field-error" id="' + name + '-error"></p></div>';
}
function setupForm() {
  return '<form id="setup-form" novalidate><div class="form-grid">' + field('balance', 'Số dư bạn đã kiểm tra', '', 'VNĐ', 'Số tiền thực tế bạn biết gần nhất.') +
    field('fee', 'Phí mỗi lượt gửi xe', 3000, 'VNĐ', 'Điều chỉnh theo mức phí của bạn.', 1000000) + field('frequency', 'Tần suất trung bình', 7, 'lượt/tuần', 'Có thể thay đổi khi lịch học thay đổi.', 1000) +
    field('reserve', 'Ngưỡng dự phòng', 2, 'lượt', 'Nhắc chuẩn bị nạp khi còn ít lượt.', 1000) + '</div><details class="advanced"><summary>Thời điểm xác nhận số dư</summary><div class="field"><label for="confirmedAt">Bạn biết số dư này vào lúc nào?</label><input id="confirmedAt" name="confirmedAt" type="datetime-local" value="' + localInput(Date.now()) + '" max="' + localInput(Date.now()) + '" required aria-describedby="confirmedAt-error"><p class="field-error" id="confirmedAt-error"></p></div></details><p class="form-error" role="alert"></p><button class="button primary full" type="submit">Bắt đầu theo dõi ' + icon('arrow') + '</button></form>';
}
function shell(content, view) {
  return '<header class="site-header"><div class="header-inner"><a href="#overview" class="brand" aria-label="Lượt — Tổng quan"><span class="brand-mark">L<span></span></span><span>Lượt<span class="brand-dot">.</span></span></a>' +
    '<nav aria-label="Điều hướng chính"><a href="#overview" class="nav-link ' + (view === 'overview' ? 'active' : '') + '" ' + (view === 'overview' ? 'aria-current="page"' : '') + '>' + icon('grid') + 'Tổng quan</a><a href="#settings" class="nav-link ' + (view === 'settings' ? 'active' : '') + '" ' + (view === 'settings' ? 'aria-current="page"' : '') + '>' + icon('settings') + 'Thiết lập</a></nav>' +
    '<div class="header-tools">' + (state?.isDemo ? '<span class="demo-tag">Dữ liệu mẫu</span>' : '') + button('Dùng thử demo', 'demo', 'secondary', 'plus') + '</div></div></header>' +
    '<main id="main" tabindex="-1">' + (storageError ? '<div class="notice error" role="alert">' + icon('alert') + '<div>' + esc(storageError) + '</div></div>' : '') + content + '</main>' +
    '<footer><span>Lượt<span class="brand-dot">.</span> <span class="footer-tagline">Chủ động mỗi lượt đến trường.</span></span><span>' + icon('info') + 'Dữ liệu chỉ lưu trên trình duyệt này</span></footer>';
}
function emptyView() {
  return '<div class="page-heading"><div><h1>Chủ động mỗi lượt đến trường.</h1><p>Một chút chuẩn bị, bớt một lần lo hết tiền thẻ xe.</p></div>' + button('Cách tính', 'help', 'text', 'info') + '</div>' +
    '<section class="onboarding"><div class="welcome-copy"><div class="welcome-icon">' + icon('leaf') + '</div><h2>Biết còn bao nhiêu lượt.<br>Yên tâm trước khi đi.</h2><p>Nhập thông tin thẻ một lần. Lượt giúp bạn ước tính thời gian sử dụng và biết lúc nên chuẩn bị nạp thêm.</p><ul class="benefits"><li>' + icon('check') + 'Nhìn nhanh số lượt còn lại</li><li>' + icon('check') + 'Chủ động với ngưỡng dự phòng của bạn</li><li>' + icon('check') + 'Cập nhật khi sử dụng hoặc nạp tiền</li></ul><div class="welcome-note">' + icon('info') + '<p>Đây là công cụ ước tính cá nhân, chưa kết nối với hệ thống HUST.</p></div></div><div class="setup-panel"><h2>Thiết lập thẻ của bạn</h2><p class="section-subtitle">Không cần tài khoản. Bắt đầu với thông tin bạn đã biết.</p>' + setupForm() + '<p class="setup-demo">Muốn xem trước? <button class="inline-button" data-action="demo">Dùng dữ liệu mẫu</button></p></div></section>' +
    '<div class="privacy-note">' + icon('check') + '<p>Thông tin ở lại trên thiết bị của bạn. Không yêu cầu mã sinh viên, số thẻ hay thông tin cá nhân.</p></div>';
}
const statusCopy = {
  safe: ['check', 'Đang trong ngưỡng an toàn', 'Bạn còn đủ lượt cho kế hoạch hiện tại.'],
  near: ['alert', 'Đang gần ngưỡng dự phòng', 'Bạn sắp chạm ngưỡng đã chọn. Hãy lên kế hoạch nạp thêm.'],
  low: ['alert', 'Đã đến lúc chuẩn bị nạp tiền', 'Số lượt còn lại đã bằng hoặc thấp hơn ngưỡng dự phòng.'],
  empty: ['alert', 'Không đủ tiền cho một lượt', 'Hãy nạp thêm và ghi nhận lại trước lần gửi xe tiếp theo.'],
  free: ['check', 'Mức phí hiện tại là 0đ', 'Không giới hạn số lượt theo số dư ở mức phí này.'],
};
function duration(days) { return days === null ? 'Chưa dự đoán thời gian' : days === 0 ? 'Ngay bây giờ' : 'Khoảng ' + num(days) + ' ngày'; }
function dashboard() {
  const f = forecast(state);
  const status = statusCopy[f.status];
  const nextDate = f.prepareDays == null ? 'Chưa xác định' : f.prepareDays === 0 ? 'Nên chuẩn bị ngay' : dateOnly(Date.now() + f.prepareDays * DAY);
  return '<div class="page-heading"><div><h1>Tổng quan thẻ xe</h1><p>Mọi thứ bạn cần biết, trước lượt gửi xe tiếp theo.</p></div>' + button('Cách tính', 'help', 'text', 'info') + '</div>' +
    (state.isDemo ? '<div class="demo-notice"><span>Bạn đang dùng dữ liệu mẫu. Mọi thao tác vẫn được lưu trên trình duyệt.</span><button class="inline-button" data-action="setup">Dùng thông tin của tôi ' + icon('arrow') + '</button></div>' : '') +
    '<div class="overview-grid"><section class="balance-panel" aria-labelledby="remaining-label"><div class="panel-top"><span class="card-label">Thẻ gửi xe · Theo dõi cá nhân</span><span class="status-pill ' + f.status + '">' + icon(status[0]) + status[1] + '</span></div><div class="remaining-value"><strong data-testid="remaining">' + (f.remaining === null ? '∞' : num(f.remaining)) + '</strong><div><h2 id="remaining-label">lượt còn lại</h2><span>Ước tính theo thông tin của bạn</span></div></div><div class="balance-details"><div><span>Số dư ước tính</span><strong data-testid="balance">' + money(f.balance) + '</strong></div><div><span>Dự kiến dùng được</span><strong data-testid="duration">' + (f.days == null ? 'Chưa xác định' : num(f.days) + ' ngày') + '</strong></div><div><span>Phí mỗi lượt</span><strong>' + money(state.fee) + '</strong></div></div><div class="balance-bottom">' + icon('clock') + '<span>Cập nhật: ' + stamp(state.updatedAt) + '</span></div></section>' +
    '<section class="next-panel" aria-labelledby="next-title"><div class="section-line"><span class="icon-tile">' + icon('calendar') + '</span><h2 id="next-title">Lần nạp tiếp theo</h2></div><p class="muted">Nên chuẩn bị nạp tiền</p><strong class="next-date" data-testid="prepare-date">' + nextDate + '</strong><p class="next-duration" data-testid="prepare-days">' + (f.prepareDays == null ? (state.fee === 0 ? 'Không cần dự báo khi phí bằng 0.' : 'Nhập tần suất để dự đoán thời điểm.') : duration(f.prepareDays)) + '</p><div class="reserve-line"><span>Ngưỡng dự phòng</span><a href="#settings">' + state.reserve + ' lượt ' + icon('arrow') + '</a></div><p class="microcopy">Thời điểm chạm ngưỡng dự phòng, trước khi hết lượt.</p></section></div>' +
    (['near', 'low', 'empty'].includes(f.status) ? '<div class="notice warning" role="status">' + icon('alert') + '<div><strong>' + status[1] + '</strong><p>' + status[2] + '</p></div><button class="button compact secondary" data-action="topup">Ghi nhận nạp tiền</button></div>' : '') +
    '<div class="work-grid"><section class="panel quick-panel" aria-labelledby="quick-title"><div class="section-heading"><div><h2 id="quick-title">Cập nhật nhanh</h2><p>Giữ dự đoán sát với việc sử dụng của bạn.</p></div><span class="live-label"><span></span>Tính lại khi lưu</span></div><div class="action-tabs" role="tablist" aria-label="Loại cập nhật">' + [['usage', 'Gửi xe', 'plus'], ['topup', 'Nạp thêm', 'wallet'], ['confirm', 'Xác nhận số dư', 'check']].map(([id, text, glyph]) => '<button role="tab" id="tab-' + id + '" aria-controls="action-content" aria-selected="' + (mode === id) + '" class="action-tab ' + (mode === id ? 'selected' : '') + '" data-action="' + id + '">' + icon(glyph) + text + '</button>').join('') + '</div><div id="action-content" role="tabpanel" aria-labelledby="tab-' + mode + '">' + quickForm(f) + '</div></section>' +
    '<aside class="context-panel"><h2>Theo nhịp đến trường</h2><div class="frequency-display"><strong>' + state.frequency + '</strong><span>lượt / tuần</span></div><p>Lịch học thay đổi? Điều chỉnh tần suất để dự đoán phù hợp hơn.</p><a href="#settings" class="text-link">Chỉnh tần suất ' + icon('arrow') + '</a><hr><div class="context-row">' + icon('info') + '<div><strong>Ước tính, không phải tra cứu</strong><p>Chưa đồng bộ số dư HUST. Hãy xác nhận lại số dư khi có thông tin thực tế.</p></div></div><p class="last-confirmed">Số dư được xác nhận gần nhất<br><strong>' + stamp(state.confirmedAt) + '</strong></p></aside></div>' + recentHistory();
}
function quickForm(f) {
  const weeks = [];
  const boundary = weekStart(state.anchorAt);
  for (let cursor = weekStart(Date.now()); cursor >= boundary; ) {
    weeks.push(cursor);
    const previous = new Date(cursor); previous.setDate(previous.getDate() - 7); cursor = previous.getTime();
  }
  const selectedWeek = weeks.includes(usageWeek) ? usageWeek : weeks[0];
  const actualCount = state.actualWeeks[String(selectedWeek)]?.count || 0;
  const periodStart = Math.max(selectedWeek, state.anchorAt);
  const end = new Date(selectedWeek); end.setDate(end.getDate() + 7);
  const periodEnd = Math.min(Date.now(), end.getTime() - 1);
  const period = (selectedWeek === weeks[0] ? 'Tuần này, từ ' : 'Từ ') + stamp(periodStart) + (selectedWeek === weeks[0] ? ' đến hiện tại' : ' đến ' + stamp(periodEnd));
  const periodControl = weeks.length > 1 ? '<div class="field"><label for="usageWeek">Khoảng theo dõi</label><select id="usageWeek" name="week">' + weeks.map(week => '<option value="' + week + '" ' + (week === selectedWeek ? 'selected' : '') + '>' + (week === weeks[0] ? 'Tuần này' : 'Tuần từ ' + dateOnly(Math.max(week, state.anchorAt))) + '</option>').join('') + '</select></div>' : '<input type="hidden" name="week" value="' + selectedWeek + '">';
  if (mode === 'usage') return '<form id="quick-form" data-type="usage" novalidate>' + periodControl + '<div class="usage-summary"><span>' + period + '</span><strong>Đã xác nhận <span data-testid="actual-count">' + actualCount + '</span> lượt</strong></div><div class="usage-choices"><label><input type="radio" name="usageMode" value="add" ' + (usageMode === 'add' ? 'checked' : '') + '> Thêm 1 lượt</label><label><input type="radio" name="usageMode" value="total" ' + (usageMode === 'total' ? 'checked' : '') + '> Điều chỉnh tổng lượt</label></div>' +
    (usageMode === 'total' ? field('count', 'Tổng lượt thực tế trong khoảng trên', actualCount, 'lượt', 'Nhập tổng đúng, không phải số lượt tăng thêm.', 10000) : '<input type="hidden" name="count" value="' + (actualCount + 1) + '"><p class="action-explainer">Ghi nhận thêm một lượt vào tổng thực tế của khoảng trên. Nếu còn lượt chưa ghi nhận, hãy điều chỉnh tổng.</p>') +
    '<div class="preview" id="action-preview"></div><p class="microcopy">Lượt thực tế thay thế phần dự đoán của cùng khoảng, không trừ hai lần.</p><p class="form-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">' + icon('check') + (usageMode === 'add' ? 'Ghi nhận 1 lượt' : 'Lưu tổng lượt') + '</button><button class="button text" type="button" data-action="cancel-quick">Hủy</button></div></form>';
  if (mode === 'topup') return '<form id="quick-form" data-type="topup" novalidate><p class="action-explainer">Ghi nhận khoản tiền bạn đã nạp vào thẻ. Ứng dụng không thực hiện thanh toán.</p>' + field('amount', 'Số tiền vừa nạp thêm', '', 'VNĐ', 'Khoản nạp được cộng vào số dư ước tính hiện tại.') + '<div class="amount-presets">' + [30000, 50000, 100000].map(amount => '<button type="button" data-amount="' + amount + '">' + money(amount) + '</button>').join('') + '</div><div class="preview" id="action-preview"></div><p class="form-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">' + icon('plus') + 'Lưu khoản nạp</button><button class="button text" type="button" data-action="cancel-quick">Hủy</button></div></form>';
  return '<form id="quick-form" data-type="confirm" novalidate><p class="action-explainer">Vừa kiểm tra được số dư thực tế? Dùng số tiền đó làm mốc dự báo mới.</p>' + field('confirmedBalance', 'Số dư thực tế vừa kiểm tra', '', 'VNĐ', 'Thay thế số dư đang theo dõi, không cộng thêm.') + '<div class="preview" id="action-preview"></div><p class="microcopy">Thời điểm xác nhận sẽ được ghi nhận khi bạn lưu.</p><p class="form-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">' + icon('check') + 'Xác nhận số dư</button><button class="button text" type="button" data-action="cancel-quick">Hủy</button></div></form>';
}
function recentHistory() {
  const shown = state.history.slice(0, 5);
  return '<section class="activity-section"><div class="section-heading"><div><h2>Cập nhật gần đây</h2><p>Các thao tác bạn đã ghi nhận, không phải lịch sử quẹt thẻ HUST.</p></div></div><ul class="activity-list">' + shown.map(item => '<li><span class="activity-icon">' + icon(item.type === 'topup' ? 'wallet' : item.type === 'usage' ? 'plus' : item.type === 'settings' ? 'settings' : 'check') + '</span><div><strong>' + esc(item.detail) + '</strong><span>' + stamp(item.at) + '</span></div><span class="activity-amount">' + (item.amount == null ? '' : (item.type === 'topup' ? '+' : '') + money(item.amount)) + '</span></li>').join('') + '</ul></section>';
}
function settingsView() {
  if (!state) return emptyView();
  return '<div class="page-heading"><div><h1>Thiết lập theo cách bạn đi học</h1><p>Điều chỉnh thói quen sử dụng, giữ mọi dự đoán nhất quán.</p></div></div><div class="settings-layout"><section class="panel"><h2>Thông tin dự báo</h2><p class="section-subtitle">Thay đổi chỉ được áp dụng khi bạn lưu.</p><form id="settings-form" novalidate>' + field('fee', 'Phí mỗi lượt', state.fee, 'VNĐ', 'Cho phép bằng 0 nếu không tính phí.', 1000000) + field('frequency', 'Tần suất trung bình', state.frequency, 'lượt/tuần', 'Nhập 0 nếu hiện tại bạn không sử dụng.', 1000) + field('reserve', 'Ngưỡng dự phòng', state.reserve, 'lượt', 'Chỉ thay đổi cảnh báo và thời điểm nên nạp tiền.', 1000) + '<div class="notice neutral">' + icon('info') + '<p>Đổi phí hoặc tần suất sẽ dùng số dư ước tính hiện tại làm mốc dự báo mới. Thời điểm xác nhận số dư thực tế vẫn được giữ nguyên.</p></div><p class="form-error" role="alert"></p><div class="form-actions"><button type="submit" class="button primary">Lưu thay đổi ' + icon('check') + '</button><button type="button" class="button text" data-action="cancel-settings">Hủy</button></div></form></section><aside class="settings-aside"><section><span class="icon-tile">' + icon('wallet') + '</span><h2>Muốn sửa lại số dư?</h2><p>Dùng số tiền thực tế bạn vừa kiểm tra để bắt đầu một dự báo mới.</p>' + button('Xác nhận lại số dư', 'go-confirm', 'secondary', 'check') + '</section><section><h2>Dữ liệu trên thiết bị</h2><p>Thông tin chỉ lưu trên trình duyệt hiện tại. Không đồng bộ giữa các thiết bị.</p><dl class="data-details"><div><dt>Xác nhận số dư</dt><dd>' + stamp(state.confirmedAt) + '</dd></div><div><dt>Mốc dự báo</dt><dd>' + stamp(state.anchorAt) + '</dd></div><div><dt>Cập nhật gần nhất</dt><dd>' + stamp(state.updatedAt) + '</dd></div></dl></section><section class="danger-section"><h2>Bắt đầu lại</h2><p>Xóa thông tin thẻ, thiết lập và các cập nhật trên trình duyệt này.</p>' + button('Xóa dữ liệu', 'reset', 'danger', 'reset') + '</section></aside></div>';
}
function render() {
  const view = location.hash === '#settings' ? 'settings' : 'overview';
  app.innerHTML = shell(view === 'settings' ? settingsView() : state ? dashboard() : emptyView(), view);
  const f = state ? forecast(state) : null;
  lastForecastSignature = f ? JSON.stringify([f.balance, f.status, weekStart(Date.now())]) : '';
  updatePreview();
}
function getAction(form) {
  const data = new FormData(form);
  if (form.dataset.type === 'usage') return { type: 'usage', count: data.get('count'), week: data.get('week') };
  if (form.dataset.type === 'topup') return { type: 'topup', amount: data.get('amount') };
  return { type: 'confirm', balance: data.get('confirmedBalance') };
}
function updatePreview() {
  const form = document.querySelector('#quick-form');
  const preview = document.querySelector('#action-preview');
  if (!form || !preview || !state) return;
  const current = forecast(state);
  let next;
  try { next = forecast(updateState(state, getAction(form))); } catch { next = null; }
  preview.innerHTML = '<span>Trước cập nhật<strong>' + money(current.balance) + '</strong></span>' + icon('arrow') + '<span>Sau cập nhật<strong>' + (next ? money(next.balance) : '—') + '</strong></span><span class="preview-trips">' + (next ? (next.remaining == null ? 'Không giới hạn lượt' : next.remaining + ' lượt còn lại') : 'Nhập thông tin để xem trước') + '</span>';
}
function showErrors(form, errors) {
  form.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  for (const [name, message] of Object.entries(errors)) {
    const input = form.elements.namedItem(name);
    if (input) { input.setAttribute('aria-invalid', 'true'); const error = form.querySelector('#' + name + '-error'); if (error) error.textContent = message; }
  }
  const first = form.querySelector('[aria-invalid="true"]');
  if (first) { const details = first.closest('details'); if (details) details.open = true; first.focus(); }
  form.querySelector('.form-error').textContent = Object.keys(errors).length ? 'Vui lòng kiểm tra các thông tin được đánh dấu.' : '';
}
function closeModal() {
  if (modal.open) modal.close();
}
function openModal(name, content) {
  returnFocus = document.activeElement;
  modalName = name;
  modal.innerHTML = '<div class="modal-content"><button type="button" class="icon-button close-modal" data-action="close-modal" aria-label="Đóng">' + icon('close') + '</button>' + content + '</div>';
  modal.showModal();
}
function showHelp() {
  openModal('help', '<h2 id="modal-title">Lượt tính như thế nào?</h2><p class="section-subtitle">Một công cụ chuẩn bị trước, từ thông tin bạn cung cấp.</p><div class="help-content"><h3>Từ số dư đến số lượt</h3><p>Số lượt còn lại là phần nguyên của số dư ước tính chia phí mỗi lượt. Thời gian sử dụng dựa trên tần suất trung bình mỗi tuần.</p><h3>Dự đoán và lượt thực tế</h3><p>Thời gian trôi qua được quy đổi thành lượt dự đoán. Khi bạn xác nhận tổng lượt thực tế trong tuần, tổng đó thay thế phần dự đoán của cùng khoảng. Sau thời điểm xác nhận, ứng dụng tiếp tục ước tính cho thời gian mới.</p><h3>Chuẩn bị trước khi hết lượt</h3><p>Thời điểm nên nạp tiền là lúc dự kiến chạm ngưỡng dự phòng. Cảnh báo xuất hiện khi gần ngưỡng (cách khoảng một ngày sử dụng), bằng hoặc thấp hơn ngưỡng.</p><h3>Mốc dự báo mới</h3><p>Nạp tiền, đổi phí hoặc đổi tần suất sẽ chốt số dư ước tính hiện tại và bắt đầu khoảng theo dõi mới. Xác nhận số dư thực tế sẽ thay thế số dư và cập nhật thời điểm xác nhận.</p><div class="notice neutral">' + icon('info') + '<p>Phí 0đ: không giới hạn lượt theo số dư. Tần suất 0: chưa dự đoán thời gian. Cảnh báo chỉ hiển thị khi mở website; không phải thông báo nền.</p></div><p>Dữ liệu được lưu trên trình duyệt hiện tại. Website chưa kết nối hoặc tra cứu số dư HUST.</p></div>' + button('Đã hiểu', 'close-modal', 'primary'));
}
function showDemo() {
  if (!state && !storageError) { persist(demoState(), 'Đã tạo dữ liệu mẫu. Bạn có thể thử tất cả thao tác.'); return; }
  openModal('demo', '<h2 id="modal-title">Chọn tình huống demo</h2><p class="section-subtitle">Dữ liệu mẫu sẽ thay thế thông tin đang lưu trên trình duyệt này.</p><form id="demo-form"><div class="demo-options">' + [['safe', 'Đủ lượt sử dụng', '30.000đ · 10 lượt còn lại'], ['low', 'Chạm ngưỡng dự phòng', '6.000đ · 2 lượt còn lại'], ['empty', 'Cần nạp thêm tiền', '0đ · Không đủ một lượt']].map(([value, label, description], i) => '<label><input type="radio" name="scenario" value="' + value + '" ' + (!i ? 'checked' : '') + '><span><strong>' + label + '</strong><small>' + description + '</small></span></label>').join('') + '</div><div class="form-actions"><button class="button primary" type="submit">Dùng mẫu này</button>' + button('Hủy', 'close-modal', 'text') + '</div></form>');
}
document.addEventListener('click', event => {
  const target = event.target.closest('[data-action], [data-amount]');
  if (!target) return;
  if (target.dataset.amount) { const input = document.querySelector('#amount'); if (input) { input.value = target.dataset.amount; input.focus(); updatePreview(); } return; }
  switch (target.dataset.action) {
    case 'demo': showDemo(); break;
    case 'help': showHelp(); break;
    case 'setup': openModal('setup', '<h2 id="modal-title">Theo dõi thẻ của bạn</h2><p class="section-subtitle">Lưu thiết lập mới sẽ thay thế dữ liệu hiện tại.</p>' + setupForm()); break;
    case 'usage': case 'topup': case 'confirm': mode = target.dataset.action; usageMode = 'add'; dirty = false; render(); document.querySelector('#tab-' + mode)?.focus(); break;
    case 'cancel-quick': mode = 'usage'; usageMode = 'add'; dirty = false; render(); document.querySelector('#quick-title')?.scrollIntoView({ block: 'nearest' }); break;
    case 'cancel-settings': location.hash = 'overview'; break;
    case 'go-confirm': mode = 'confirm'; location.hash = 'overview'; break;
    case 'close-modal': closeModal(); break;
    case 'reset': openModal('reset', '<span class="icon-tile danger-tile">' + icon('reset') + '</span><h2 id="modal-title">Xóa dữ liệu và bắt đầu lại?</h2><p>Thông tin thẻ, thiết lập và các cập nhật trên trình duyệt này sẽ bị xóa. Thao tác này không ảnh hưởng đến thẻ hoặc số dư HUST của bạn.</p><p class="form-error" role="alert"></p><div class="form-actions">' + button('Hủy', 'close-modal', 'secondary') + button('Xóa dữ liệu', 'confirm-reset', 'danger') + '</div>'); break;
    case 'confirm-reset': {
      const error = clearState(storage);
      if (error) { modal.querySelector('.form-error').textContent = error; break; }
      state = null; storageError = null; mode = 'usage'; closeModal(); location.hash = 'overview'; render(); notify('Đã xóa dữ liệu trên trình duyệt này.'); break;
    }
  }
});
document.addEventListener('change', event => {
  if (event.target.name === 'usageMode') { usageMode = event.target.value; render(); document.querySelector('input[name="usageMode"]:checked')?.focus(); }
  if (event.target.id === 'usageWeek') { usageWeek = Number(event.target.value); render(); document.querySelector('#usageWeek')?.focus(); }
});
document.addEventListener('keydown', event => {
  if (!event.target.matches('.action-tab') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const tabs = [...document.querySelectorAll('.action-tab')];
  const index = tabs.indexOf(event.target);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].click();
});
document.addEventListener('input', event => {
  if (event.target.closest('form')) dirty = true;
  if (event.target.closest('#quick-form')) updatePreview();
  if (event.target.matches('input')) {
    event.target.removeAttribute('aria-invalid');
    const error = document.querySelector('#' + event.target.id + '-error');
    if (error) error.textContent = '';
  }
});
document.addEventListener('submit', event => {
  const form = event.target;
  event.preventDefault();
  try {
    if (form.id === 'demo-form') { persist(demoState(Date.now(), new FormData(form).get('scenario')), 'Đã thay bằng tình huống mẫu.'); return; }
    if (form.id === 'setup-form') {
      const data = Object.fromEntries(new FormData(form));
      data.confirmedAt = new Date(data.confirmedAt).getTime();
      const errors = validateSettings(data);
      showErrors(form, errors);
      if (Object.keys(errors).length) return;
      persist(createState(data), 'Đã lưu thông tin thẻ. Bắt đầu theo dõi nhé!');
      location.hash = 'overview'; return;
    }
    if (form.id === 'settings-form') {
      const data = Object.fromEntries(new FormData(form));
      const errors = validateSettings({ ...state, ...data });
      showErrors(form, errors);
      if (Object.keys(errors).length) return;
      persist(updateState(state, { type: 'settings', settings: data }), 'Đã lưu thiết lập và tính lại dự đoán.'); return;
    }
    if (form.id === 'quick-form') {
      const action = getAction(form);
      const now = Date.now();
      const next = updateState(state, action, now);
      const message = action.type === 'topup' ? 'Đã ghi nhận khoản nạp và cập nhật số lượt.' : action.type === 'confirm' ? 'Đã xác nhận số dư và bắt đầu dự báo mới.' : 'Đã cập nhật lượt thực tế, không trừ lặp dự đoán.';
      persist(next, message);
    }
  } catch (error) {
    const errorBox = form.querySelector('.form-error');
    if (errorBox) errorBox.textContent = error.message;
    const input = form.querySelector('input:not([type="hidden"]):not([type="radio"])');
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  }
});
modal.addEventListener('close', () => { modalName = null; if (returnFocus?.isConnected) returnFocus.focus(); });
modal.addEventListener('click', event => { if (event.target === modal) { const bounds = modal.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeModal(); } });
window.addEventListener('hashchange', () => { dirty = false; render(); document.querySelector('#main')?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY || event.key === null) { const loaded = loadState(storage); state = loaded.state; storageError = loaded.error; closeModal(); render(); notify('Thông tin đã được cập nhật từ một cửa sổ khác.'); }
});
// Refresh derived values without destroying a form the user is editing.
setInterval(() => {
  if (!state || dirty || modal.open || location.hash === '#settings' || document.activeElement?.matches('input, select')) return;
  const f = forecast(state);
  const signature = JSON.stringify([f.balance, f.status, weekStart(Date.now())]);
  if (signature !== lastForecastSignature) render();
}, 30000);
window.addEventListener('focus', () => { if (state && !dirty && !modal.open && !document.activeElement?.matches('input, select')) render(); });
render();
