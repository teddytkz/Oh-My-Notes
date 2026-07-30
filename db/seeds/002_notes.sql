INSERT IGNORE INTO `notes` (`id`, `user_id`, `title`, `created_at`, `updated_at`)
SELECT 101, `id`, 'Meeting notes', NOW(), NOW() FROM `users` WHERE `email` = 'admin@admin'
UNION ALL
SELECT 102, `id`, 'Project ideas', NOW(), NOW() FROM `users` WHERE `email` = 'admin@admin'
UNION ALL
SELECT 103, `id`, 'Reading list', NOW(), NOW() FROM `users` WHERE `email` = 'admin@admin';
