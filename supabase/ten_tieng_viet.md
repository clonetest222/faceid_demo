# Tên bảng / cột tiếng Việt (migration 025)

Toàn bộ bảng và cột trong schema `public` được đổi sang **tiếng Việt không dấu**, chữ thường, nối bằng `_` (migration `025_ten_tieng_viet.sql`, giữ nguyên dữ liệu).

Quy ước:

- Cùng một tên tiếng Anh → cùng một tên tiếng Việt ở mọi bảng: `cinema_id` → `rap_id`, `show_id` → `suat_id`, `username` → `ten_dang_nhap`, `status` → `trang_thai`, `created_at` → `tao_luc`, `kind`/`type` → `loai`, `name` → `ten`, `code` → `ma`…
- Khoá ngoại tới bảng khác: `<bảng>_id` (`rap_id`, `phim_id`, `phong_id`, `suat_id`, `ca_id`); thời điểm: `…_luc` (`tao_luc`, `dung_luc`, `gui_luc`).
- Giữ nguyên: `id`, `email` (từ mượn quen dùng), tiền tố `vneid_` (tên riêng VNeID).
- Không đổi: tên hàm RPC, tên tham số (`p_…`), khoá JSON gửi lên (`p->>'seat_map'`…), khoá JSON và tên cột **trả về** của RPC (ví dụ `staff_list_s` vẫn trả `username`, `display_name`) – đây là hợp đồng với web; tên chỉ mục / ràng buộc (`tickets_pkey`…) giữ như cũ.
- Giá trị dữ liệu không đổi (`'held'`, `'sold'`, `'valid'`, `'refunded'`, `'quanly'`…).

## Bảng

| Tên cũ | Tên mới | Nội dung |
|---|---|---|
| `app_config` | `cau_hinh` | cấu hình chung (site_url, otp_mode) |
| `app_secrets` | `bi_mat` | khoá bí mật máy chủ (ký QR) |
| `app_settings` | `thiet_lap` | thiết lập chuỗi (phút giữ ghế) |
| `app_users` | `tai_khoan` | tài khoản (khách, nhân viên, quản lý) |
| `attendance` | `cham_cong` | chấm công |
| `audit_logs` | `nhat_ky` | nhật ký hoạt động |
| `cinema_films` | `phim_rap` | phân phối phim cho rạp |
| `cinemas` | `rap` | rạp / cơ sở |
| `email_blocklist` | `chan_email` | tên miền email bị chặn |
| `email_otps` | `otp_email` | mã OTP email (mua vé không tài khoản) |
| `films` | `phim` | phim |
| `group_members` | `thanh_vien_doan` | thành viên đoàn (học sinh) |
| `groups` | `doan` | vé đoàn |
| `leaves` | `nghi_phep` | nghỉ phép / tăng ca |
| `mail_outbox` | `hop_thu_di` | hộp thư đi (mail vé) |
| `mock_citizens` | `cong_dan_mau` | công dân mẫu (VNeID mô phỏng) |
| `price_tiers` | `bang_gia` | bảng giá hạng A/B |
| `rooms` | `phong` | phòng chiếu |
| `seat_locks` | `giu_ghe` | giữ ghế / ghế đã bán |
| `seat_types` | `loai_ghe` | loại ghế |
| `sessions` | `phien` | phiên đăng nhập |
| `shifts` | `ca_lam` | ca làm việc |
| `shows` | `suat_chieu` | suất chiếu |
| `staff_notes` | `thuong_phat` | thưởng / vi phạm nhân viên |
| `tickets` | `ve` | vé |
| `verifications` | `xac_minh` | nhật ký xác minh (FaceID, VNeID, QR…) |
| `voucher_uses` | `luot_dung_phieu` | lượt dùng mã giảm giá |
| `vouchers` | `phieu_uu_dai` | phiếu ưu đãi (thẻ quà tặng, mã khuyến mãi) |

## Cột theo bảng

### `app_config` → `cau_hinh`

| Cột cũ | Cột mới |
|---|---|
| `k` | `khoa` |
| `v` | `gia_tri` |

### `app_secrets` → `bi_mat`

| Cột cũ | Cột mới |
|---|---|
| `k` | `khoa` |
| `v` | `gia_tri` |

### `app_settings` → `thiet_lap`

| Cột cũ | Cột mới |
|---|---|
| `key` | `khoa` |
| `value` | `gia_tri` |
| `updated_at` | `cap_nhat_luc` |

### `app_users` → `tai_khoan`

| Cột cũ | Cột mới |
|---|---|
| `username` | `ten_dang_nhap` |
| `pass_hash` | `mat_khau_bam` |
| `role` | `vai_tro` |
| `display_name` | `ten_hien_thi` |
| `created_at` | `tao_luc` |
| `email` | `email` (giữ) |
| `phone` | `dien_thoai` |
| `citizen_key` | `ma_cong_dan` |
| `dob` | `ngay_sinh` |
| `vneid_verified_at` | `vneid_xac_minh_luc` |
| `vneid_method` | `vneid_cach` |
| `points` | `diem` |
| `confirm_every` | `xac_nhan_moi_lan` |
| `cinema_id` | `rap_id` |
| `active` | `hoat_dong` |
| `position` | `chuc_vu` |
| `department` | `bo_phan` |
| `hired_at` | `ngay_vao_lam` |
| `contract_type` | `loai_hop_dong` |
| `contract_until` | `hop_dong_den` |
| `hourly_rate` | `luong_gio` |
| `salary_base` | `luong_co_ban` |
| `bonus_pct` | `thuong_phan_tram` |
| `insurance` | `bao_hiem` |
| `notes` | `ghi_chu` |
| `id` | `id` (giữ) |
| `guest` | `khach_vang_lai` |

### `attendance` → `cham_cong`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `shift_id` | `ca_id` |
| `username` | `ten_dang_nhap` |
| `check_in` | `gio_vao` |
| `check_out` | `gio_ra` |
| `method` | `phuong_thuc` |
| `late_min` | `phut_tre` |
| `face_record` | `ban_ghi_mat` |
| `note` | `ghi_chu` |

### `audit_logs` → `nhat_ky`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `t` | `thoi_diem` |
| `type` | `loai` |
| `msg` | `noi_dung` |
| `ok` | `thanh_cong` |

### `cinema_films` → `phim_rap`

| Cột cũ | Cột mới |
|---|---|
| `cinema_id` | `rap_id` |
| `film_id` | `phim_id` |
| `active` | `hoat_dong` |
| `id` | `id` (giữ) |

### `cinemas` → `rap`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `name` | `ten` |
| `city` | `thanh_pho` |
| `district` | `quan_huyen` |
| `address` | `dia_chi` |
| `hotline` | `duong_day_nong` |
| `tier` | `hang` |
| `prices` | `gia_ve` |
| `active` | `hoat_dong` |
| `hold_min` | `phut_giu` |

### `email_blocklist` → `chan_email`

| Cột cũ | Cột mới |
|---|---|
| `domain` | `ten_mien` |
| `note` | `ghi_chu` |
| `created_at` | `tao_luc` |

### `email_otps` → `otp_email`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `email` | `email` (giữ) |
| `code_hash` | `ma_bam` |
| `name` | `ten` |
| `phone` | `dien_thoai` |
| `attempts` | `so_lan_thu` |
| `expires_at` | `het_han` |
| `used_at` | `dung_luc` |
| `created_at` | `tao_luc` |

### `films` → `phim`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `title` | `tieu_de` |
| `rating` | `do_tuoi` |
| `dur` | `thoi_luong` |
| `genre` | `the_loai` |
| `img` | `anh` |
| `active` | `hoat_dong` |
| `created_at` | `tao_luc` |
| `release_at` | `khoi_chieu` |
| `status` | `trang_thai` |
| `synopsis` | `tom_tat` |
| `director` | `dao_dien` |
| `cast_names` | `dien_vien` |
| `lang` | `ngon_ngu` |
| `backdrop` | `anh_nen` |
| `unrated` | `chua_phan_loai` |
| `hot` | `noi_bat` |
| `source` | `nguon` |

### `group_members` → `thanh_vien_doan`

| Cột cũ | Cột mới |
|---|---|
| `card` | `ma_the` |
| `group_code` | `ma_doan` |
| `idx` | `stt` |
| `name` | `ten` |
| `dob` | `ngay_sinh` |
| `cls` | `lop` |
| `entered` | `da_vao` |
| `entered_at` | `vao_luc` |
| `spot` | `soat_ngau_nhien` |
| `id` | `id` (giữ) |

### `groups` → `doan`

| Cột cũ | Cột mới |
|---|---|
| `code` | `ma` |
| `show_id` | `suat_id` |
| `seats` | `cac_ghe` |
| `teacher` | `giao_vien` |
| `teacher_key` | `ma_giao_vien` |
| `org` | `to_chuc` |
| `total` | `tong_tien` |
| `status` | `trang_thai` |
| `counted` | `so_dem` |
| `entered_count` | `so_da_vao` |
| `face_ok` | `khop_mat` |
| `face_score` | `diem_mat` |
| `created_at` | `tao_luc` |
| `id` | `id` (giữ) |

### `leaves` → `nghi_phep`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `username` | `ten_dang_nhap` |
| `cinema_id` | `rap_id` |
| `kind` | `loai` |
| `day_from` | `tu_ngay` |
| `day_to` | `den_ngay` |
| `hours` | `so_gio` |
| `reason` | `ly_do` |
| `status` | `trang_thai` |
| `decided_by` | `nguoi_duyet` |
| `created_at` | `tao_luc` |

### `mail_outbox` → `hop_thu_di`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `to_email` | `email_nhan` |
| `to_name` | `ten_nguoi_nhan` |
| `username` | `ten_dang_nhap` |
| `subject` | `chu_de` |
| `html` | `noi_dung_html` |
| `kind` | `loai` |
| `ref` | `tham_chieu` |
| `status` | `trang_thai` |
| `request_id` | `yeu_cau_id` |
| `error` | `loi` |
| `created_at` | `tao_luc` |
| `sent_at` | `gui_luc` |

### `mock_citizens` → `cong_dan_mau`

| Cột cũ | Cột mới |
|---|---|
| `key` | `ma_cong_dan` |
| `name` | `ten` |
| `dob` | `ngay_sinh` |
| `id_number` | `so_giay_to` |
| `face_template` | `mau_mat` |
| `template_source` | `nguon_mau` |
| `template_at` | `lay_mau_luc` |
| `id` | `id` (giữ) |

### `price_tiers` → `bang_gia`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `name` | `ten` |
| `prices` | `gia_ve` |
| `updated_at` | `cap_nhat_luc` |

### `rooms` → `phong`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `cinema_id` | `rap_id` |
| `name` | `ten` |
| `kind` | `loai` |
| `rows` | `so_hang` |
| `cols` | `so_cot` |
| `vip` | `hang_vip` |
| `blocked` | `ghe_khoa` |
| `active` | `hoat_dong` |
| `note` | `ghi_chu` |
| `vip_seats` | `ghe_vip` |
| `couple` | `ghe_doi` |
| `seat_map` | `so_do_ghe` |
| `layout` | `bo_cuc` |

### `seat_locks` → `giu_ghe`

| Cột cũ | Cột mới |
|---|---|
| `show_id` | `suat_id` |
| `seat` | `ghe` |
| `status` | `trang_thai` |
| `hold_id` | `ma_giu` |
| `until` | `giu_den` |
| `grp` | `theo_doan` |
| `id` | `id` (giữ) |

### `seat_types` → `loai_ghe`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `name` | `ten` |
| `persons` | `so_nguoi` |
| `surcharge_a` | `phu_thu_a` |
| `surcharge_b` | `phu_thu_b` |
| `color` | `mau_sac` |
| `icon` | `bieu_tuong` |
| `sellable` | `ban_duoc` |
| `sort` | `thu_tu` |
| `builtin` | `co_san` |
| `active` | `hoat_dong` |
| `fixed_a` | `gia_co_dinh_a` |
| `fixed_b` | `gia_co_dinh_b` |

### `sessions` → `phien`

| Cột cũ | Cột mới |
|---|---|
| `token` | `ma_phien` |
| `username` | `ten_dang_nhap` |
| `created_at` | `tao_luc` |
| `expires_at` | `het_han` |

### `shifts` → `ca_lam`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `cinema_id` | `rap_id` |
| `username` | `ten_dang_nhap` |
| `day` | `ngay` |
| `start_at` | `bat_dau` |
| `end_at` | `ket_thuc` |
| `kind` | `loai` |
| `duty` | `nhiem_vu` |
| `status` | `trang_thai` |
| `note` | `ghi_chu` |
| `created_by` | `nguoi_tao` |
| `created_at` | `tao_luc` |

### `shows` → `suat_chieu`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `film_id` | `phim_id` |
| `room_id` | `phong_id` |
| `start_at` | `bat_dau` |
| `end_at` | `ket_thuc` |
| `created_at` | `tao_luc` |
| `cinema_id` | `rap_id` |
| `format` | `dinh_dang` |
| `status` | `trang_thai` |
| `cancel_reason` | `ly_do_huy` |

### `staff_notes` → `thuong_phat`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `username` | `ten_dang_nhap` |
| `kind` | `loai` |
| `amount` | `so_tien` |
| `note` | `ghi_chu` |
| `created_by` | `nguoi_tao` |
| `created_at` | `tao_luc` |

### `tickets` → `ve`

| Cột cũ | Cột mới |
|---|---|
| `code` | `ma` |
| `order_id` | `ma_don` |
| `device_id` | `thiet_bi_id` |
| `show_id` | `suat_id` |
| `seat` | `ghe` |
| `viewer_name` | `ten_nguoi_xem` |
| `aud` | `doi_tuong` |
| `verified` | `da_xac_minh` |
| `need_doc` | `can_giay_to` |
| `reason` | `ly_do` |
| `price` | `gia` |
| `status` | `trang_thai` |
| `channel` | `kenh` |
| `created_at` | `tao_luc` |
| `used_at` | `dung_luc` |
| `owner_user` | `chu_so_huu` |
| `viewer_user` | `nguoi_xem` |
| `sold_by` | `nguoi_ban` |
| `id` | `id` (giữ) |

### `verifications` → `xac_minh`

| Cột cũ | Cột mới |
|---|---|
| `id` | `id` (giữ) |
| `created_at` | `tao_luc` |
| `kind` | `loai` |
| `ok` | `thanh_cong` |
| `citizen_key` | `ma_cong_dan` |
| `account_name` | `ten_tai_khoan` |
| `device_id` | `thiet_bi_id` |
| `method` | `phuong_thuc` |
| `liveness` | `nguoi_that` |
| `score` | `diem_so` |
| `distance` | `khoang_cach` |
| `detail` | `chi_tiet` |

### `voucher_uses` → `luot_dung_phieu`

| Cột cũ | Cột mới |
|---|---|
| `code` | `ma` |
| `username` | `ten_dang_nhap` |
| `used_at` | `dung_luc` |
| `id` | `id` (giữ) |

### `vouchers` → `phieu_uu_dai`

| Cột cũ | Cột mới |
|---|---|
| `code` | `ma` |
| `kind` | `loai` |
| `amount` | `so_tien` |
| `percent` | `phan_tram` |
| `owner_user` | `chu_so_huu` |
| `expires_at` | `het_han` |
| `used_at` | `dung_luc` |
| `used_by` | `dung_boi` |
| `created_at` | `tao_luc` |
| `id` | `id` (giữ) |

Tổng: 28 bảng, 239 cột đổi tên.
