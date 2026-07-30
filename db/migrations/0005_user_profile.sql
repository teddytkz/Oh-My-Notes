ALTER TABLE `users`
  ADD COLUMN `username` varchar(32) NULL,
  ADD COLUMN `name` varchar(255) NOT NULL DEFAULT '',
  ADD COLUMN `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

UPDATE `users` SET `username` = SUBSTRING_INDEX(`email`, '@', 1) WHERE `username` IS NULL;

-- Disambiguate collisions between email local-parts (e.g. two different
-- domains sharing the same local-part) before the unique constraint is added.
UPDATE `users` u
JOIN (
  SELECT id, CONCAT(username, '-', id) AS deduped
  FROM (
    SELECT id, username, ROW_NUMBER() OVER (PARTITION BY username ORDER BY id) AS rn
    FROM `users`
  ) ranked
  WHERE rn > 1
) dupes ON dupes.id = u.id
SET u.username = dupes.deduped;

ALTER TABLE `users` MODIFY COLUMN `username` varchar(32) NOT NULL;
ALTER TABLE `users` ADD CONSTRAINT `users_username_unique` UNIQUE (`username`);
