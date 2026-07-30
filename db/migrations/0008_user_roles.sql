ALTER TABLE `users`
  ADD COLUMN `role` ENUM('administrator', 'user') NOT NULL DEFAULT 'user';

UPDATE `users` SET `role` = 'administrator' WHERE `email` = 'admin@admin';
