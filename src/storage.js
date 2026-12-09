import { STORAGE_KEY, isValidState } from './engine.js';
export function loadState(storage, now = Date.now()) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { state: null, error: null };
    const state = JSON.parse(raw);
    if (!isValidState(state, now)) throw new Error('invalid');
    return { state, error: null };
  } catch { return { state: null, error: 'Không đọc được dữ liệu đã lưu. Bạn có thể thiết lập lại; dữ liệu cũ chưa bị ghi đè.' }; }
}
export function saveState(storage, state) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); return null; }
  catch { return 'Không lưu được trên trình duyệt này. Thông tin chỉ giữ trong phiên đang mở. Hãy cho phép lưu trữ trước khi đóng trang.'; }
}
export function clearState(storage) {
  try { storage.removeItem(STORAGE_KEY); return null; }
  catch { return 'Chưa xóa được dữ liệu đã lưu. Hãy kiểm tra quyền lưu trữ của trình duyệt rồi thử lại.'; }
}
