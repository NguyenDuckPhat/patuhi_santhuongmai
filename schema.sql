-- ==============================================================
-- DATABASE SCHEMA: Sàn Thương Mại Điện Tử Patuhi
-- Tương thích: MySQL 8.0+ / MariaDB / Laragon
-- ==============================================================

CREATE DATABASE IF NOT EXISTS `patuhi_santhuongmai` 
CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE `patuhi_santhuongmai`;

-- 1. BẢNG NGƯỜI DÙNG (users)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NULL,
  `google_id` VARCHAR(100) NULL UNIQUE,
  `full_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NULL,
  `avatar` VARCHAR(255) DEFAULT '/uploads/avatars/default.png',
  `last_active_at` DATETIME NULL,
  `role` ENUM('guest', 'member', 'admin') DEFAULT 'member',
  `status` ENUM('active', 'locked') DEFAULT 'active',
  `removed_violations_count` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. BẢNG DANH MỤC SẢN PHẨM (categories)
CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `slug` VARCHAR(100) NOT NULL UNIQUE,
  `description` TEXT NULL,
  `icon` VARCHAR(100) DEFAULT 'bi-tag',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. BẢNG TIN ĐĂNG / SẢN PHẨM (products)
CREATE TABLE IF NOT EXISTS `products` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `category_id` INT NOT NULL,
  `brand` VARCHAR(100) NULL,
  `product_model` VARCHAR(100) NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `price` DECIMAL(15, 2) NOT NULL DEFAULT 0,
  `condition` ENUM('new', 'like_new', 'used', 'other') DEFAULT 'used',
  `condition_detail` VARCHAR(100) NULL,
  `location` VARCHAR(150) NOT NULL,
  `phone_contact` VARCHAR(20) NULL,
  `has_warranty` TINYINT(1) NOT NULL DEFAULT 0,
  `warranty_duration` VARCHAR(100) NULL,
  `warranty_policy` TEXT NULL,
  `defect_details` TEXT NULL,
  `accessories` VARCHAR(500) NULL,
  `delivery_method` VARCHAR(20) NULL,
  `delivery_details` VARCHAR(500) NULL,
  `return_policy` TEXT NULL,
  `is_negotiable` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('pending', 'approved', 'rejected', 'sold', 'hidden') DEFAULT 'pending',
  `is_out_of_stock` BOOLEAN NOT NULL DEFAULT FALSE,
  `quota_hidden` BOOLEAN NOT NULL DEFAULT FALSE,
  `rejection_reason` VARCHAR(255) NULL,
  `violation_sanctioned` BOOLEAN NOT NULL DEFAULT FALSE,
  `bumped_at` DATETIME NULL,
  `featured_until` DATETIME NULL,
  `vip_until` DATETIME NULL,
  `views` INT DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. BẢNG HÌNH ẢNH SẢN PHẨM (product_images)
CREATE TABLE IF NOT EXISTS `product_images` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `product_id` INT NOT NULL,
  `image_url` VARCHAR(255) NOT NULL,
  `is_primary` BOOLEAN DEFAULT FALSE,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. BẢNG YÊU THÍCH (favorites)
CREATE TABLE IF NOT EXISTS `favorites` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `product_id` INT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_user_product` (`user_id`, `product_id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. BẢNG HỘI THOẠI CHAT (conversations)
CREATE TABLE IF NOT EXISTS `conversations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `product_id` INT NOT NULL,
  `buyer_id` INT NOT NULL,
  `seller_id` INT NOT NULL,
  `last_message` TEXT NULL,
  `last_message_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_conversation` (`product_id`, `buyer_id`, `seller_id`),
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`buyer_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. BẢNG TIN NHẮN (messages)
CREATE TABLE IF NOT EXISTS `messages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `conversation_id` INT NOT NULL,
  `sender_id` INT NOT NULL,
  `content` TEXT NOT NULL,
  `is_read` BOOLEAN DEFAULT FALSE,
  `image_url` VARCHAR(500) NULL,
  `is_recalled` BOOLEAN DEFAULT FALSE,
  `recalled_at` DATETIME NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. BẢNG BÁO CÁO VI PHẠM (reports)
CREATE TABLE IF NOT EXISTS `reports` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `reporter_id` INT NOT NULL,
  `product_id` INT NOT NULL,
  `reason` ENUM('fraud', 'fake', 'offensive', 'wrong_category', 'other') NOT NULL,
  `description` TEXT NULL,
  `status` ENUM('pending', 'reviewed', 'resolved', 'dismissed') DEFAULT 'pending',
  `admin_note` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- 9. BẢNG BÌNH LUẬN SẢN PHẨM (comments)
CREATE TABLE IF NOT EXISTS `comments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `product_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `order_id` INT NULL,
  `parent_id` INT NULL,
  `content` TEXT NOT NULL,
  `rating` INT NULL,
  `status` ENUM('PENDING', 'APPROVED', 'REJECTED') DEFAULT 'PENDING',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_comments_product_status` (`product_id`, `status`),
  KEY `idx_comments_order` (`order_id`),
  KEY `idx_comments_parent` (`parent_id`),
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`parent_id`) REFERENCES `comments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seller_follows` (
  `seller_id` INT NOT NULL,
  `follower_id` INT NOT NULL,
  PRIMARY KEY (`seller_id`, `follower_id`),
  FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. BẢNG ĐƠN HÀNG THẬT (orders)
-- product_id/seller_id dùng SET NULL để giữ lịch sử khi xóa tin/user.
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `order_code` VARCHAR(30) NOT NULL UNIQUE,
  `buyer_id` INT NOT NULL,
  `seller_id` INT NULL,
  `product_id` INT NULL,
  `product_title` VARCHAR(255) NOT NULL,
  `product_image` VARCHAR(255) NULL,
  `seller_name` VARCHAR(100) NULL,
  `quantity` INT NOT NULL,
  `unit_price` DECIMAL(15, 2) NOT NULL,
  `total_amount` DECIMAL(15, 2) NOT NULL,
  `receiver_name` VARCHAR(100) NOT NULL,
  `receiver_phone` VARCHAR(20) NOT NULL,
  `shipping_address` VARCHAR(300) NOT NULL,
  `note` VARCHAR(300) NULL,
  `status` ENUM('pending', 'confirmed', 'shipping', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_orders_buyer` (`buyer_id`, `created_at`),
  KEY `idx_orders_seller` (`seller_id`, `created_at`),
  KEY `idx_orders_status` (`status`),
  FOREIGN KEY (`buyer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT,
  FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. LỊCH SỬ TRẠNG THÁI ĐƠN HÀNG
CREATE TABLE IF NOT EXISTS `order_status_history` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `order_id` INT NOT NULL,
  `from_status` ENUM('pending', 'confirmed', 'shipping', 'completed', 'cancelled') NULL,
  `to_status` ENUM('pending', 'confirmed', 'shipping', 'completed', 'cancelled') NOT NULL,
  `changed_by` INT NULL,
  `changed_by_role` ENUM('buyer', 'seller', 'system') NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THÔNG BÁO THEO DÕI VÀ BÌNH LUẬN ĐÃ DUYỆT
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `recipient_id` INT NOT NULL,
  `actor_id` INT NOT NULL,
  `type` ENUM('follow', 'comment') NOT NULL,
  `product_id` INT NULL,
  `comment_id` INT NULL UNIQUE,
  `read_at` DATETIME NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_notifications_recipient` (`recipient_id`, `id`),
  KEY `idx_notifications_unread` (`recipient_id`, `read_at`),
  FOREIGN KEY (`recipient_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`comment_id`) REFERENCES `comments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. YÊU CẦU MUA DỊCH VỤ QUẢNG BÁ / GÓI NGƯỜI BÁN
CREATE TABLE IF NOT EXISTS `promotion_purchases` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `product_id` INT NULL,
  `service_code` VARCHAR(40) NOT NULL,
  `duration_units` INT NOT NULL DEFAULT 1,
  `amount` DECIMAL(15, 2) NOT NULL,
  `reference` VARCHAR(40) NOT NULL UNIQUE,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `campaign_title` VARCHAR(120) NULL,
  `campaign_image_url` VARCHAR(500) NULL,
  `campaign_target_url` VARCHAR(500) NULL,
  `starts_at` DATETIME NULL,
  `ends_at` DATETIME NULL,
  `admin_note` VARCHAR(500) NULL,
  `reviewed_by` INT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_promotion_purchases_user` (`user_id`, `created_at`),
  KEY `idx_promotion_purchases_status` (`status`, `created_at`),
  KEY `idx_promotion_purchases_service` (`service_code`, `status`, `ends_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. GÓI HỘI VIÊN, HẠN MỨC VÀ ĐƠN THANH TOÁN
CREATE TABLE IF NOT EXISTS `membership_plans` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(24) NOT NULL UNIQUE,
  `name` VARCHAR(60) NOT NULL,
  `price` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `cycle_days` INT NOT NULL DEFAULT 30,
  `listing_quota` INT NOT NULL,
  `active_listing_limit` INT NOT NULL,
  `boost_quota` INT NOT NULL DEFAULT 0,
  `vip_quota` INT NOT NULL DEFAULT 0,
  `vip_days` INT NOT NULL DEFAULT 0,
  `seller_badge` VARCHAR(24) NOT NULL DEFAULT 'Thường',
  `advanced_stats` BOOLEAN NOT NULL DEFAULT FALSE,
  `private_store` BOOLEAN NOT NULL DEFAULT FALSE,
  `is_enabled` BOOLEAN NOT NULL DEFAULT TRUE,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_subscriptions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `plan_id` INT NOT NULL,
  `status` ENUM('active','expired','cancelled') NOT NULL DEFAULT 'active',
  `starts_at` DATETIME NOT NULL,
  `ends_at` DATETIME NOT NULL,
  `plan_snapshot` JSON NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_subscription_user_expiry` (`user_id`,`status`,`ends_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`plan_id`) REFERENCES `membership_plans`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_quotas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `period_start` DATE NOT NULL,
  `period_end` DATE NOT NULL,
  `plan_code` VARCHAR(24) NOT NULL DEFAULT 'free',
  `listing_limit` INT NOT NULL,
  `listing_used` INT NOT NULL DEFAULT 0,
  `extra_listings` INT NOT NULL DEFAULT 0,
  `active_listing_limit` INT NOT NULL,
  `boost_limit` INT NOT NULL DEFAULT 0,
  `boost_used` INT NOT NULL DEFAULT 0,
  `vip_limit` INT NOT NULL DEFAULT 0,
  `vip_used` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_user_quota_period` (`user_id`,`period_start`),
  KEY `idx_user_quota_expiry` (`period_end`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`plan_code`) REFERENCES `membership_plans`(`code`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_packages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `code` VARCHAR(40) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `service_type` ENUM('extra_listing','boost','vip','store','banner') NOT NULL,
  `price` DECIMAL(15,2) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `duration_days` INT NOT NULL DEFAULT 0,
  `is_enabled` BOOLEAN NOT NULL DEFAULT TRUE,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_orders` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `reference` VARCHAR(48) NOT NULL UNIQUE,
  `item_type` ENUM('membership','service','legacy_promotion') NOT NULL,
  `item_code` VARCHAR(40) NOT NULL,
  `product_id` INT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `amount` DECIMAL(15,2) NOT NULL,
  `currency` VARCHAR(3) NOT NULL DEFAULT 'VND',
  `status` ENUM('pending','paid','failed','cancelled') NOT NULL DEFAULT 'pending',
  `provider` VARCHAR(40) NOT NULL DEFAULT 'manual',
  `paid_at` DATETIME NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_payment_user_history` (`user_id`,`created_at`),
  KEY `idx_payment_status_date` (`status`,`created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_transactions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `payment_order_id` INT NOT NULL,
  `provider` VARCHAR(40) NOT NULL,
  `provider_transaction_id` VARCHAR(120) NOT NULL UNIQUE,
  `amount` DECIMAL(15,2) NOT NULL,
  `signature_valid` BOOLEAN NOT NULL,
  `payload` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_payment_transaction_order` (`payment_order_id`,`created_at`),
  FOREIGN KEY (`payment_order_id`) REFERENCES `payment_orders`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `listing_promotions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `product_id` INT NOT NULL,
  `payment_order_id` INT NULL,
  `promotion_type` ENUM('boost','vip') NOT NULL,
  `starts_at` DATETIME NOT NULL,
  `ends_at` DATETIME NOT NULL,
  `source` ENUM('membership','purchase') NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_listing_promotion_product` (`product_id`,`promotion_type`,`ends_at`),
  KEY `idx_listing_promotion_user` (`user_id`,`created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`payment_order_id`) REFERENCES `payment_orders`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quota_usage_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `quota_id` INT NULL,
  `product_id` INT NULL,
  `actor_id` INT NULL,
  `action` VARCHAR(40) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `details` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_quota_usage_user` (`user_id`,`created_at`),
  KEY `idx_quota_usage_action` (`action`,`created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`quota_id`) REFERENCES `user_quotas`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `membership_plans` (`code`,`name`,`price`,`cycle_days`,`listing_quota`,`active_listing_limit`,`boost_quota`,`vip_quota`,`vip_days`,`seller_badge`,`advanced_stats`,`private_store`,`is_enabled`,`display_order`) VALUES
('free','FREE',0,30,30,15,0,0,0,'Thường',FALSE,FALSE,TRUE,0),
('pro','PRO',99000,30,100,50,20,3,3,'PRO',TRUE,TRUE,TRUE,1),
('vip','VIP',199000,30,300,150,50,10,3,'VIP',TRUE,TRUE,TRUE,2);

INSERT IGNORE INTO `service_packages` (`code`,`name`,`service_type`,`price`,`quantity`,`duration_days`,`is_enabled`,`display_order`) VALUES
('extra_listing','Mua thêm 1 lượt đăng','extra_listing',5000,1,0,TRUE,0),
('boost_once','Đẩy tin 1 lần','boost',5000,1,0,TRUE,1),
('vip_1d','Tin VIP 1 ngày','vip',10000,1,1,TRUE,2),
('vip_3d','Tin VIP 3 ngày','vip',25000,1,3,TRUE,3),
('vip_7d','Tin VIP 7 ngày','vip',50000,1,7,TRUE,4),
('vip_30d','Tin VIP 30 ngày','vip',150000,1,30,TRUE,5);
