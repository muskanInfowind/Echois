-- Add thumbnail_path to entry_media for video poster frames
alter table entry_media add column if not exists thumbnail_path text null;
