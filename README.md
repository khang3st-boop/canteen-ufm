# Căn tin UFM – App đặt món

Node >= 18, không cần cài thư viện. Chạy thử trên máy: `npm start` → http://localhost:3000

## Tài khoản thật
- Sinh viên/giảng viên: tự **Đăng ký** bằng họ tên + MSSV + mật khẩu (≥ 6 ký tự), sau đó **Đăng nhập** bằng MSSV + mật khẩu.
- Căn tin: **Đăng ký** cần "Mã đăng ký căn tin" (biến môi trường `CANTEEN_SETUP_CODE`; nếu không đặt, server tự sinh và in ra log lúc khởi động). Chỉ đưa mã này cho nhân viên căn tin.
- Mật khẩu được băm (scrypt + salt), phiên đăng nhập bằng cookie HttpOnly 30 ngày, giới hạn thử sai.

## Đưa lên mạng để quét QR (cần HTTPS + ổ đĩa lưu dữ liệu)
Biến môi trường: `CANTEEN_SETUP_CODE` (bắt buộc đặt), `DATA_DIR` (thư mục lưu db.json, phải là ổ đĩa bền vững), `PORT` (host thường tự đặt).
Dockerfile có sẵn (dữ liệu ở `/data`). Ví dụ Render/Railway/Fly.io: tạo Web Service từ thư mục này, gắn Disk/Volume vào `/data`.
Có HTTPS rồi thì tạo QR trỏ tới địa chỉ đó (in ra dán ở căn tin).

## Còn là mô phỏng
- Thanh toán online (nút "Đã chuyển khoản") – cần gắn MoMo/VNPay/VietQR + webhook.
- Dữ liệu demo: chạy với `SEED_DEMO=1` khi cần số liệu mẫu 7 ngày.
