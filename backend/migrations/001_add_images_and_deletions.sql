-- Migration: Add image sharing and message deletion support to MySQL
-- Safe and idempotent: preserves all existing users and messages records.

DROP PROCEDURE IF EXISTS migrate_messages_v1;
DELIMITER $$
CREATE PROCEDURE migrate_messages_v1()
BEGIN
  -- Allow NULL message text for image-only messages
  ALTER TABLE `messages` MODIFY COLUMN `message` TEXT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND COLUMN_NAME = 'type'
  ) THEN
    ALTER TABLE `messages`
      ADD COLUMN `type` ENUM('text', 'image') NOT NULL DEFAULT 'text' AFTER `receiverId`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND COLUMN_NAME = 'imageUrl'
  ) THEN
    ALTER TABLE `messages`
      ADD COLUMN `imageUrl` VARCHAR(512) NULL DEFAULT NULL AFTER `message`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND COLUMN_NAME = 'imagePublicId'
  ) THEN
    ALTER TABLE `messages`
      ADD COLUMN `imagePublicId` VARCHAR(255) NULL DEFAULT NULL AFTER `imageUrl`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND COLUMN_NAME = 'deletedForEveryone'
  ) THEN
    ALTER TABLE `messages`
      ADD COLUMN `deletedForEveryone` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND COLUMN_NAME = 'deletedAt'
  ) THEN
    ALTER TABLE `messages`
      ADD COLUMN `deletedAt` DATETIME NULL DEFAULT NULL AFTER `deletedForEveryone`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND INDEX_NAME = 'idx_messages_conversation'
  ) THEN
    ALTER TABLE `messages`
      ADD INDEX `idx_messages_conversation` (`senderId`, `receiverId`, `createdAt`);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND INDEX_NAME = 'idx_messages_image_public_id'
  ) THEN
    ALTER TABLE `messages`
      ADD INDEX `idx_messages_image_public_id` (`imagePublicId`);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND INDEX_NAME = 'idx_messages_deleted_for_everyone'
  ) THEN
    ALTER TABLE `messages`
      ADD INDEX `idx_messages_deleted_for_everyone` (`deletedForEveryone`);
  END IF;
END$$
DELIMITER ;

CALL migrate_messages_v1();
DROP PROCEDURE IF EXISTS migrate_messages_v1;

-- Create `message_deletions` table for per-user "Delete for Me" tracking
CREATE TABLE IF NOT EXISTS `message_deletions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `message_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `deleted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_message_user_deletion` (`message_id`, `user_id`),
  KEY `idx_message_deletions_user_id` (`user_id`),
  CONSTRAINT `fk_message_deletions_message`
    FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_message_deletions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
