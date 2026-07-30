CREATE TABLE `note_items` (
  `id` int AUTO_INCREMENT NOT NULL,
  `note_id` int NOT NULL,
  `content` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `note_items_id` PRIMARY KEY(`id`),
  CONSTRAINT `note_items_note_id_fk` FOREIGN KEY(`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);
