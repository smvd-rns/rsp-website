import { query } from "./db";

let tablesEnsured = false;
let ensurePromise: Promise<void> | null = null;

/**
 * Ensures rsp.photo_albums and rsp.photo_album_images tables exist.
 * Idempotent and cached per server process.
 */
export const ensurePhotoGalleryTables = async (): Promise<void> => {
  if (tablesEnsured) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    await query(`
      CREATE SCHEMA IF NOT EXISTS rsp;

      CREATE TABLE IF NOT EXISTS rsp.photo_albums (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        event_date DATE NOT NULL,
        location TEXT,
        description TEXT,
        gdrive_folder_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_photo_albums_event_date
        ON rsp.photo_albums (event_date DESC, id DESC);

      CREATE TABLE IF NOT EXISTS rsp.photo_album_images (
        id SERIAL PRIMARY KEY,
        album_id INTEGER NOT NULL REFERENCES rsp.photo_albums(id) ON DELETE CASCADE,
        gdrive_file_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT,
        size_bytes BIGINT,
        order_ind INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_photo_album_images_album_order
        ON rsp.photo_album_images (album_id, order_ind, id);
    `);
    tablesEnsured = true;
  })().finally(() => {
    ensurePromise = null;
  });

  return ensurePromise;
};
