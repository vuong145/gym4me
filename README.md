# Gym4Me — Quản lý Dinh dưỡng & Tập luyện (Android + Syncthing)

Ứng dụng cá nhân offline-first theo dõi **Calo, Macro, 6 vi chất ưu tiên** (Canxi, Vitamin D, Magiê, Kali, Folate B9, Vitamin A), **đề xuất thực đơn 2 bữa chính xoay vòng theo thiếu hụt 7 ngày**, và **check-in tập gym** (phân biệt rõ Ngày tập / Ngày nghỉ).

## Tính năng chính
- **Cân sống 100%:** Toàn bộ 22 nguyên liệu (từ gạo trắng sống, thịt, cá, rau, trứng gà 55g/quả đến sữa đậu nành Vinamilk Cao Canxi 220ml/hộp) đều chuẩn hóa theo định lượng cân sống.
- **TDEE Ngày tập vs. Ngày nghỉ riêng biệt:** Tự nhập mục tiêu 2 mức (tránh cộng trùng calo tập); biểu đồ Calo phân màu **Cam (Ngày tập)** và **Xanh dương (Ngày nghỉ)**.
- **Đề xuất xoay vòng thông minh (7 ngày):** Tính điểm thiếu hụt lũy kế của 6 vi chất ưu tiên + số ngày chưa ăn từng món → gợi ý cặp `[Protein] + [Rau luân phiên] + [Bổ sung nếu thiếu]` cho 2 bữa chính và áp dụng 1 chạm.
- **Backup tự động qua Syncthing:** Trên Android, app tự lưu file JSON vào `Documents/Gym4Me/gym4me-backup.json`.

## Chạy thử trên PC (không cần cài Android Studio)
```powershell
npm install
npm run dev
```

## Build file `.apk` tự động trên GitHub Actions (0 GB rác trên máy)
1. Push thư mục này lên 1 repo GitHub (có thể để Private).
2. Vào tab **Actions** → chạy workflow **Build Android APK** → tải file `gym4me-android-apk` về điện thoại cài đặt.
3. *(Khuyên dùng để update APK không bị mất dữ liệu)*: Tạo 1 keystore cố định 1 lần (có thể chạy trên GitHub Codespaces hoặc máy có Java) và lưu 4 GitHub Secrets:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
   *(Nếu chưa cài Secrets, workflow vẫn tự xuất `gym4me-debug.apk` dùng bình thường — trước khi cài đè bản mới chỉ cần bấm **Lưu ra Documents** để giữ backup JSON qua Syncthing).*

## Cấu hình Syncthing (POCO ↔ PC)
1. Trên điện thoại POCO, mở **Syncthing** → thêm thư mục `Documents/Gym4Me`.
2. Chia sẻ thư mục đó về máy tính (chạy `D:\dev\Syncthing\run_syncthing.bat`) → chọn thư mục lưu trên ổ `D:` (ví dụ `D:\Chung\_tools\gym4me\backups`).
3. Mỗi khi bạn nhập bữa ăn trên điện thoại, file `gym4me-backup.json` tự đồng bộ về PC sau vài giây.
