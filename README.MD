# Lượt — MVP thẻ gửi xe HUST

Website demo các chức năng nhóm A/B: ước tính lượt gửi xe và thời điểm cần nạp tiền, cập nhật lượt thực tế, ghi nhận nạp tiền và xác nhận số dư.

## Chạy trên máy

Cần **Node.js 20 trở lên**. Ứng dụng không có thư viện bên ngoài nên không cần chạy `npm install`.

```sh
npm run dev
```

Mở http://localhost:5173. Để đổi cổng:

```sh
npm run dev -- --port 5174
```

## Build và xem thử

```sh
npm run build
npm run preview
```

Build tạo thư mục `dist/` để đưa lên dịch vụ lưu trữ website tĩnh. Preview dùng cổng 5173; nếu cổng đang được dùng, chạy `npm run preview -- --port 5175`. Cần mở qua máy chủ HTTP để tải ES modules và lưu dữ liệu theo địa chỉ website.

## Demo và chức năng

Bấm **Dùng thử demo** để nạp dữ liệu mẫu có sẵn trong ứng dụng. Nếu đã có dữ liệu, ứng dụng yêu cầu xác nhận trước khi thay bằng mẫu.

- Thiết lập số dư, phí mỗi lượt, tần suất gửi xe và ngưỡng dự phòng.
- Dự báo lượt còn lại theo thời gian và thời điểm nên chuẩn bị nạp.
- Ghi nhận lượt thực tế, sửa tổng lượt trong tuần để điều chỉnh dự báo.
- Ghi nhận nạp tiền, xác nhận lại số dư và xem lịch sử thay đổi.
- Cảnh báo khi gần hết hoặc hết lượt; giao diện dùng được trên máy tính và điện thoại.

## Phạm vi

Dữ liệu lưu bằng LocalStorage trên từng trình duyệt và địa chỉ website. Dự báo dựa trên phí cố định và thông tin người dùng nhập; chưa kết nối hệ thống HUST, đồng bộ giữa thiết bị, thanh toán hoặc gửi thông báo nền.
