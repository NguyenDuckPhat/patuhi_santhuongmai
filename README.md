# 🛒 Sàn Thương Mại Điện Tử & Trao Đổi Đồ Cũ Patuhi (C2C Marketplace)

Hệ thống Website & RESTful API hoàn chỉnh xây dựng bằng **Node.js, Express, Sequelize (MySQL / SQLite), Socket.io, JWT Authentication và Giao diện Web Responsive hiện đại**.

---

## 📋 Danh Sách 35 Yêu Cầu Đã Được Hiện Thực

1. ✅ **Khởi tạo dự án Node.js, Express**: Cấu hình `package.json`, cài đặt các thư viện cần thiết, thiết lập môi trường `.env`.
2. ✅ **Thiết kế cấu trúc thư mục dự án**: Cấu trúc MVC chuẩn (`src/config`, `src/models`, `src/controllers`, `src/middlewares`, `src/routes`, `src/utils`, `public`, `test`).
3. ✅ **Kết nối cơ sở dữ liệu MySQL hoặc MongoDB**: Sử dụng **Sequelize** hỗ trợ kết nối trực tiếp MySQL (mặc định trong Laragon: `localhost:3306`, user `root`, pass `""`), tự động tạo database `patuhi_santhuongmai` nếu chưa có. Đồng thời hỗ trợ cơ chế SQLite dự phòng thông minh khi MySQL chưa bật. Cung cấp cả file `schema.sql` để import trực tiếp qua HeidiSQL/phpMyAdmin.
4. ✅ **Thiết kế bảng người dùng**: Bảng `users` với đầy đủ trường: `id`, `username`, `email`, `password` (hash bcrypt), `full_name`, `phone`, `avatar`, `role` (`guest`, `member`, `admin`), `status` (`active`, `locked`).
5. ✅ **Đăng ký tài khoản**: `POST /api/auth/register`, kiểm tra validation (độ dài, định dạng email, sđt Việt Nam), chống trùng lặp `username`/`email`.
6. ✅ **Đăng nhập, đăng xuất**: `POST /api/auth/login`, `POST /api/auth/logout`. Hỗ trợ đăng nhập bằng username hoặc email, cấp JWT Token và thiết lập Cookie httpOnly.
7. ✅ **Phân quyền khách, thành viên, quản trị viên**:
   - `guest`: Xem danh sách sản phẩm, chi tiết sản phẩm, tìm kiếm, lọc danh mục/giá.
   - `member`: Đăng tin, sửa/xóa tin của mình, yêu thích, nhắn tin, báo cáo vi phạm, theo dõi báo cáo.
   - `admin`: Duyệt tin, khóa/mở khóa user, quản lý danh mục, xử lý báo cáo, xem thống kê dashboard.
8. ✅ **Quản lý thông tin tài khoản**: `GET /api/users/profile`, `PUT /api/users/profile` (cập nhật họ tên, sđt, đổi avatar), `PUT /api/users/change-password` (kiểm tra mật khẩu cũ), `GET /api/users/my-listings`.
9. ✅ **Middleware xác thực và phân quyền**: `authenticate` (kiểm tra JWT từ Bearer header hoặc Cookie), `optionalAuth` (gán user nếu có token), `authorize(...roles)` (kiểm tra quyền role).
10. ✅ **Xem danh sách sản phẩm**: `GET /api/products` (phân trang, sắp xếp theo mới nhất, giá tăng/giảm, lượt xem, kèm ảnh chính, người bán, danh mục).
11. ✅ **Xem chi tiết sản phẩm**: `GET /api/products/:id` (tăng lượt xem, hiển thị thư viện ảnh, thông tin người bán, tình trạng yêu thích, 4 sản phẩm liên quan).
12. ✅ **Tìm kiếm sản phẩm**: Tham số `?q=...` tìm kiếm trong tiêu đề và mô tả sản phẩm.
13. ✅ **Lọc sản phẩm theo danh mục, giá**: Tham số `?category_id=...`, `?min_price=...`, `?max_price=...`, `?condition=...`, `?location=...`.
14. ✅ **Đăng tin bán sản phẩm**: `POST /api/products`, hỗ trợ tải lên tối đa 5 hình ảnh qua Multer, lưu vào `public/uploads/products/`. Tin mới của thành viên có trạng thái `pending` chờ duyệt.
15. ✅ **Sửa thông tin tin đăng**: `PUT /api/products/:id`, chỉ chủ sở hữu hoặc admin mới có quyền sửa, hỗ trợ thêm ảnh mới và xóa ảnh cũ. Thành viên gửi cập nhật sẽ chuyển tin về `pending`, xóa lý do từ chối cũ và tạm ngừng công khai cho đến khi admin duyệt; chủ tin và admin vẫn xem được nội dung chờ duyệt.
16. ✅ **Xóa tin đăng**: `DELETE /api/products/:id`, xóa bản ghi trong DB và tự động dọn dẹp các file ảnh vật lý trên ổ cứng.
17. ✅ **Quản lý hình ảnh sản phẩm**: Tải nhiều ảnh qua Multer, gán ảnh chính (`is_primary`), xóa ảnh khi sửa hoặc xóa tin.
18. ✅ **Quản lý trạng thái tin đăng**: `PATCH /api/products/:id/status` (`pending`, `approved`, `rejected`, `sold`, `hidden`). Thành viên có thể đổi sang `sold` hoặc `hidden`.
19. ✅ **Quản lý danh sách yêu thích**: `GET /api/favorites`.
20. ✅ **Thêm sản phẩm vào yêu thích**: `POST /api/favorites/:productId`.
21. ✅ **Xóa sản phẩm khỏi yêu thích**: `DELETE /api/favorites/:productId`.
22. ✅ **Nhắn tin giữa người mua và người bán**: Hỗ trợ Real-time thông qua **Socket.io** (`join_conversation`, `receive_message`) và REST API `POST /api/chat/conversations` (mở/tạo hội thoại theo sản phẩm).
23. ✅ **Xem lịch sử tin nhắn**: `GET /api/chat/conversations` (danh sách hội thoại) và `GET /api/chat/conversations/:id/messages` (danh sách tin nhắn, tự động đánh dấu đã đọc).
24. ✅ **Báo cáo vi phạm tin đăng**: `POST /api/reports` với các lý do: `fraud` (lừa đảo), `fake` (hàng giả), `offensive` (phản cảm), `wrong_category` (sai danh mục), `other`.
25. ✅ **Theo dõi trạng thái xử lý báo cáo**: `GET /api/reports/my-reports` (`pending`, `reviewed`, `resolved`, `dismissed`) kèm ghi chú phản hồi từ Quản trị viên.
26. ✅ **Kiểm tra quyền thành viên khi sử dụng chức năng**: Người dùng chưa đăng nhập hoặc bị khóa sẽ nhận được mã lỗi `401 Unauthorized` hoặc `403 Forbidden` cùng thông báo rõ ràng.
27. ✅ **Duyệt tin đăng**: Admin duyệt (`PATCH /api/admin/products/:id/review` với action `approve` hoặc `reject` kèm lý do).
28. ✅ **Quản lý người dùng**: `GET /api/admin/users` (tìm kiếm, lọc vai trò, lọc trạng thái, phân trang).
29. ✅ **Khóa hoặc mở khóa tài khoản**: `PATCH /api/admin/users/:id/status` (đổi trạng thái `active` <-> `locked`). Chặn người bị khóa đăng nhập ngay lập tức.
30. ✅ **Quản lý danh mục sản phẩm**: `POST`, `PUT`, `DELETE /api/admin/categories` (CRUD danh mục với icon, slug, tên).
31. ✅ **Xử lý báo cáo vi phạm**: `GET /api/admin/reports`, `PATCH /api/admin/reports/:id/process` (duyệt báo cáo, nhập ghi chú, tùy chọn gỡ bỏ tin vi phạm tự động).
32. ✅ **Thống kê số lượng người dùng**: `GET /api/admin/dashboard/stats` (tổng user, đang hoạt động, bị khóa, số admin, số member).
33. ✅ **Thống kê tin đăng**: Thống kê tổng số tin, tin chờ duyệt, tin đã duyệt, tin đã bán, tin bị từ chối, và tin theo từng danh mục.
34. ✅ **Thống kê báo cáo**: Tổng số báo cáo, báo cáo chờ xử lý, báo cáo đã giải quyết, báo cáo đã bác bỏ.
35. ✅ **Kiểm thử API và giao diện**: 
    - Bộ kiểm thử tự động `test/test-api.js` và `test/test-product-violations.js` kiểm tra các API và luồng tự động khóa tài khoản vi phạm.
    - Giao diện web hoàn chỉnh, trực quan, chạy trực tiếp tại `http://localhost:3000`.
36. ✅ **Tự động khóa tài khoản vi phạm**: Khi admin gỡ/xóa đủ số sản phẩm đã bị báo cáo, hệ thống cộng dồn số lần vi phạm và khóa tài khoản tự động. Mặc định ngưỡng là 5 sản phẩm, có thể đổi bằng `PRODUCT_VIOLATION_BAN_THRESHOLD`.
37. ✅ **Dịch vụ quảng bá và gói người bán**: So sánh gói, thanh toán demo, kích hoạt tự động và lịch sử dịch vụ; hỗ trợ đẩy tin, tin nổi bật, VIP, PRO, gian hàng chuyên nghiệp và banner.
38. ✅ **Chuông thông báo trên navbar**: Người dùng đã đăng nhập nhận thông báo khi có người theo dõi hoặc bình luận trên tin đăng được Admin duyệt. Danh sách hiển thị người tương tác, nội dung xem trước, thời gian và số chưa đọc; hỗ trợ phân trang, đọc tất cả, mở hồ sơ/bài viết và cập nhật qua Socket.io. Thông báo và trạng thái đã đọc được lưu trong cơ sở dữ liệu; bảng mới tự tạo khi khởi động máy chủ. API: `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`. Kiểm thử riêng bằng `npm run test:notifications`.

### Dịch vụ quảng bá & gói người bán

- Đăng tin thông thường: **miễn phí**.
- Quảng cáo bài đăng có ba gói: **Basic** (đẩy tin lên đầu, **5.000đ/lượt**), **Pro** (tin nổi bật, **10.000đ/ngày**) và **Pro Max** (tin VIP, **30.000đ/7 ngày**). Chọn tin đăng đã được duyệt trước khi chọn gói tại `/services`.
- Gói người bán PRO: **99.000đ/tháng**; Gian hàng chuyên nghiệp: **199.000đ/tháng**.
- Banner quảng cáo trang chủ: **500.000đ/tháng** (nhập tiêu đề, URL ảnh và liên kết đích).
- Thanh toán tại `/services`: chọn gói và thời lượng → **Tiếp tục thanh toán** → xem số tiền, tài khoản mô phỏng và nội dung chuyển khoản → **Tôi đã chuyển khoản**. Hệ thống xác nhận và kích hoạt dịch vụ ngay, không cần Admin duyệt. Đây là **thanh toán demo, không cần chuyển tiền thật**.
- Đơn mới ở trạng thái **Chờ thanh toán** và có thể mở lại từ **Lịch sử dịch vụ** sau khi tải lại trang. Xác nhận lại cùng một đơn không kích hoạt hoặc cộng thời hạn hai lần; mua thêm một đơn mới sẽ nối tiếp thời hạn gói hiện có.
- Tin VIP/nổi bật được gắn nhãn và ưu tiên trong danh sách; đẩy tin cập nhật vị trí ở danh sách mới nhất. PRO/gian hàng chuyên nghiệp hiển thị huy hiệu trên hồ sơ người bán; banner đã duyệt chạy trên trang chủ trong thời hạn.
- API: `GET /api/promotions/services`, `POST /api/promotions/purchases`, `POST /api/promotions/purchases/:id/confirm-payment` (chỉ chủ giao dịch), `GET /api/promotions/mine`, `GET /api/promotions/banners`; Admin theo dõi bằng `GET /api/admin/promotions` và có thể xử lý thủ công bằng `PATCH /api/admin/promotions/:id/review`.

### Tự động khóa người bán vi phạm

- Mặc định khóa tài khoản khi có **5 sản phẩm khác nhau** bị admin gỡ trong phần xử lý báo cáo (`resolved` + `hide_product: true`) hoặc xóa khi còn báo cáo chưa bị bác bỏ.
- Mỗi sản phẩm chỉ tính một lần, kể cả khi có nhiều báo cáo hoặc đã gỡ rồi mới xóa. Người bán tự xóa tin, admin xóa tin không có báo cáo, hoặc báo cáo bị bác bỏ không cộng vi phạm.
- Số vi phạm được lưu trên tài khoản, vẫn giữ sau khi xóa sản phẩm. Bộ đếm bắt đầu từ các lần xử lý mới sau khi bật chức năng; lịch sử tin đã xóa trước đó không thể khôi phục để tính lại.
- Tài khoản bị khóa không thể đăng nhập hoặc dùng API yêu cầu đăng nhập; kết nối chat hiện tại cũng bị ngắt. Admin có thể mở khóa thủ công, bộ đếm vẫn được giữ và vi phạm mới sẽ khóa lại tài khoản. Tài khoản quản trị viên được xử lý thủ công, không áp dụng khóa tự động.
- Danh sách người dùng và hồ sơ trong trang quản trị hiển thị số vi phạm/ngưỡng khóa. Thông báo xử lý cho biết khi người bán vừa bị tự động khóa.

Để dùng ngưỡng 10 sản phẩm, thêm dòng sau vào `.env` rồi khởi động lại máy chủ. Các cột dữ liệu cần thiết được bổ sung tự động khi khởi động:

```dotenv
PRODUCT_VIOLATION_BAN_THRESHOLD=10
```

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Ứng Dụng

### 1. Khởi động MySQL trong Laragon (Tùy chọn)
- Mở **Laragon** và nhấn nút **Start All** để khởi động MySQL.
- Cơ sở dữ liệu mặc định:
  - Host: `127.0.0.1`
  - Port: `3306`
  - User: `root`
  - Password: `(để trống)`
- Ứng dụng sẽ tự động tạo database `patuhi_santhuongmai` và đồng bộ cấu trúc bảng khi khởi động!
- *(Nếu chưa bật MySQL trong Laragon, hệ thống sẽ tự động dùng SQLite dự phòng `database.sqlite` để bạn trải nghiệm ngay mà không gặp lỗi).*

### 2. Khởi chạy Server
Mở terminal tại thư mục `d:\laragon\www\patuhi` và chạy:

```bash
# Cài đặt thư viện (nếu chưa cài)
npm install

# Khởi động máy chủ
npm start
```

Mở trình duyệt truy cập:
👉 **Trang chủ giao diện người dùng**: [http://localhost:3000](http://localhost:3000)  
👉 **Trang Quản Trị Admin**: [http://localhost:3000/admin](http://localhost:3000/admin)

### Google reCAPTCHA cho đăng nhập và tạo tài khoản

Tạo bộ khóa tại [Google reCAPTCHA Admin](https://www.google.com/recaptcha/admin/create), chọn **reCAPTCHA v2 → “I'm not a robot” Checkbox** và đăng ký tên miền sử dụng (thêm `localhost` để chạy trên máy). Thêm vào `.env` rồi khởi động lại server:

```dotenv
RECAPTCHA_SITE_KEY=your_site_key
RECAPTCHA_SECRET_KEY=your_secret_key
```

Hai form `/login` và `/register` sẽ hiển thị ô xác minh. Server xác minh token với Google trước khi xử lý đăng nhập/đăng ký; xác minh thất bại, hết hạn hoặc lỗi kết nối đều bị từ chối. Secret Key chỉ dùng ở server. Bật kiểm tra tên miền trong phần cài đặt khóa trên Google; khóa reCAPTCHA khác với khóa Google OAuth.

Quản trị viên có thể vào **Admin → Cài đặt → Google reCAPTCHA**, chọn **Bật reCAPTCHA** rồi **Lưu cài đặt**. Trạng thái được lưu trong database, giữ nguyên sau khi khởi động lại server và có hiệu lực ngay cho cả API đăng nhập lẫn đăng ký. Người dùng đang mở form cần tải lại trang. Chỉ admin được xem/sửa cài đặt này; không thể bật khi chưa có đủ hai khóa. Bảng `site_settings` được tạo tự động khi khởi động server.

Trước khi admin lưu lần đầu: ở development/test, để trống cả hai khóa thì reCAPTCHA tắt; có khóa hoặc `NODE_ENV=production` thì mặc định bật. Cài đặt đã lưu của admin được ưu tiên ở mọi môi trường, kể cả production. Luồng đăng nhập Google OAuth vẫn dùng xác thực của Google riêng.

Kiểm thử phần xác minh bằng `node --test test/test-recaptcha.js`.

### AI tư vấn & tìm sản phẩm

Widget AI xuất hiện ở góc dưới bên phải trên các trang dành cho người dùng. Để bật trả lời AI, tạo Gemini API key tại [Google AI Studio](https://aistudio.google.com/app/apikey), thêm vào file `.env` rồi khởi động lại server:

```dotenv
GEMINI_API_KEY=your_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

AI phân tích nhu cầu; backend mới truy vấn sản phẩm đang được duyệt và còn hàng để trả kết quả. Không đặt API key trong JavaScript frontend. Hạn mức miễn phí tùy theo model và chính sách hiện hành của Google.

---

## 🔑 Tài Khoản Dùng Thử Mẫu (Được Tự Động Nạp Sẵn)

| Vai trò | Tên đăng nhập | Mật khẩu | Quyền hạn |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin` | `Admin123@password` | Toàn quyền kiểm duyệt tin, quản lý user, khóa nick, danh mục, báo cáo, thống kê |
| **Thành viên 1 (Member)** | `nguyenvana` | `Password123@` | Đăng tin, chat, yêu thích, sửa/xóa tin của mình, gửi báo cáo |
| **Thành viên 2 (Member)** | `tranb` | `Password123@` | Mua bán, chat với người bán, bình luận, báo cáo vi phạm |

---

## 🧪 Chạy Kiểm Thử Tự Động (Automated Testing)

Chạy lệnh kiểm thử tích hợp toàn bộ API và phân quyền:

```bash
npm test
```

Bộ kiểm thử bao gồm các API hiện có và luồng tự động khóa người bán vi phạm. Có thể chạy riêng kiểm thử ngưỡng khóa, chống tính trùng, phiên đăng nhập/chat và nâng cấp dữ liệu bằng:

```bash
npm run test:moderation
```

Kiểm thử dịch vụ, thanh toán demo, chống xác nhận trùng và gia hạn:

```bash
npm run test:services
```

Kiểm thử cập nhật tin ở mọi trạng thái, chờ duyệt, quyền xem nội dung và thay ảnh:

```bash
npm run test:product-updates
```
