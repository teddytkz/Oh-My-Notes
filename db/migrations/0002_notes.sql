CREATE TABLE `notes` (
  `id` int AUTO_INCREMENT NOT NULL,
  `user_id` int NOT NULL,
  `title` varchar(255) NOT NULL DEFAULT 'Untitled',
  `content` text NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `notes_id` PRIMARY KEY(`id`),
  CONSTRAINT `notes_user_id_fk` FOREIGN KEY(`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
