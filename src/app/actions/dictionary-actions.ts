"use server";

import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import { fetchAndEnsureDictionaries } from "@/lib/dictionary-seed";

export const getAllDictionariesAction = async () => {
  return fetchAndEnsureDictionaries();
};

const bumpSyncMeta = async (table: string) => {
  try {
    await query(
      `INSERT INTO prod.sync_meta (id, updated_at)
       VALUES ($1, NOW())
       ON CONFLICT (id) DO UPDATE SET updated_at = NOW();`,
      [table],
    );
  } catch {
    // ignore sync_meta update failures
  }
};

const insertDictionaryName = async (table: string, name: string) => {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error("Name is required");
  }

  const existing = await query(
    `SELECT * FROM prod.${table} WHERE LOWER(TRIM(name)) = LOWER($1) LIMIT 1;`,
    [cleanName],
  );
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }

  const res = await query(
    `INSERT INTO prod.${table} (id, name)
     VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM prod.${table}), $1)
     RETURNING *;`,
    [cleanName],
  );
  await bumpSyncMeta(table);
  return res.rows[0];
};

export const createEvent = async (
  data: string | { name: string; short_name?: string },
) => {
  await verifyAdmin();
  const payload = typeof data === "string" ? { name: data } : data;
  const cleanName = payload.name.trim();
  if (!cleanName) {
    throw new Error("Event name is required");
  }

  const existing = await query(
    "SELECT id, name, short_name FROM prod.events WHERE LOWER(TRIM(name)) = LOWER($1) LIMIT 1;",
    [cleanName],
  );
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }

  const res = await query(
    `INSERT INTO prod.events (id, name, short_name)
     VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM prod.events), $1, $2)
     RETURNING id, name, short_name;`,
    [cleanName, payload.short_name?.trim() || null],
  );
  await bumpSyncMeta("events");
  return res.rows[0];
};

export const updateEvent = async (
  id: string,
  data: { name: string; short_name?: string },
) => {
  await verifyAdmin();
  await query(
    "UPDATE prod.events SET name = $1, short_name = $2 WHERE id = $3;",
    [data.name.trim(), data.short_name?.trim() || null, Number(id)],
  );
  await bumpSyncMeta("events");
};

export const createSpeaker = async (name: string) => {
  await verifyAdmin();
  return insertDictionaryName("speakers", name);
};

export const createLanguage = async (name: string, native_name?: string) => {
  await verifyAdmin();
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error("Language name is required");
  }

  const existing = await query(
    "SELECT id, name, native_name FROM prod.languages WHERE LOWER(TRIM(name)) = LOWER($1) LIMIT 1;",
    [cleanName],
  );
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }

  const res = await query(
    `INSERT INTO prod.languages (id, name, native_name)
     VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM prod.languages), $1, $2)
     RETURNING id, name, native_name;`,
    [cleanName, native_name?.trim() || null],
  );
  await bumpSyncMeta("languages");
  return res.rows[0];
};

export const createContentType = async (name: string) => {
  await verifyAdmin();
  return insertDictionaryName("content_types", name);
};

export const createVenue = async (name: string) => {
  await verifyAdmin();
  return insertDictionaryName("venues", name);
};
