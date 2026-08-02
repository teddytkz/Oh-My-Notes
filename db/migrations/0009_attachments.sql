ALTER TABLE `note_items`
  ADD COLUMN `attachment_filename` varchar(255) NULL,
  ADD COLUMN `attachment_mime_type` varchar(100) NULL,
  ADD COLUMN `attachment_size` int NULL,
  ADD COLUMN `attachment_path` varchar(500) NULL;
