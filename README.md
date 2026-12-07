# Căn tin UFM – App đặt món

Node >= 18, không cần cài thư viện. Chạy thử trên máy: `npm start` → http://localhost:3000

## Tài khoản thật
- Sinh viên/giảng viên: tự **Đăng ký** bằng họ tên + MSSV + mật khẩu (≥ 6 ký tự), sau đó **Đăng nhập** bằng MSSV + mật khẩu.
- Căn tin: **Đăng ký** cần "Mã đăng ký căn tin" (biến môi trường `CANTEEN_SETUP_CODE`; nếu không đặt, server tự sinh và in ra log lúc khởi động). Chỉ đưa mã này cho nhân viên căn tin.
- Mật khẩu được băm (scrypt + salt), phiên đăng nhập bằng cookie HttpOnly 30 ngày, giới hạn thử sai.

## Đưa lên mạng miễn phí (Render free + Neon Postgres)
- Dữ liệu: nếu có biến `DATABASE_URL` thì lưu vào Postgres (vd Neon, miễn phí); không có thì lưu file `DATA_DIR/db.json` (chạy máy cá nhân).
- Render: New → Blueprint → chọn kho này. Nhập `DATABASE_URL` (chuỗi kết nối Neon) và `CANTEEN_SETUP_CODE`.
- Gói free của Render ngủ sau ~15 phút không ai dùng; lần quét đầu tiên sau đó chờ ~30-60 giây.

## Còn là mô phỏng
- Thanh toán online (nút "Đã chuyển khoản") – cần gắn MoMo/VNPay/VietQR + webhook.
- Dữ liệu demo: chạy với `SEED_DEMO=1` khi cần số liệu mẫu 7 ngày.
