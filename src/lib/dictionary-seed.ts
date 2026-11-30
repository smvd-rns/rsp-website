import { query } from "@/lib/db";

export interface DictionaryPayload {
  speakers: { id: number; name: string }[];
  languages: { id: number; name: string; native_name: string | null }[];
  contentTypes: { id: number; name: string }[];
  venues: { id: number; name: string }[];
  events: { id: number; name: string; short_name: string | null }[];
}

/**
 * Fetches all taxonomy dictionaries from `prod.*`, automatically seeding
 * `prod.speakers`, `prod.venues`, and `prod.events` from `rsp.*` if empty.
 */
export const fetchAndEnsureDictionaries = async (): Promise<DictionaryPayload> => {
  let [speakersRes, languagesRes, contentTypesRes, venuesRes, eventsRes] =
    await Promise.all([
      query("SELECT id, name FROM prod.speakers ORDER BY name ASC;"),
      query(
        "SELECT id, name, native_name FROM prod.languages ORDER BY name ASC;",
      ),
      query("SELECT id, name FROM prod.content_types ORDER BY name ASC;"),
      query("SELECT id, name FROM prod.venues ORDER BY name ASC;"),
      query("SELECT id, name, short_name FROM prod.events ORDER BY name ASC;"),
    ]);

  let seededAny = false;

  if (speakersRes.rows.length === 0) {
    try {
      await query(`
        INSERT INTO prod.speakers (id, name)
        SELECT
          ROW_NUMBER() OVER (
            ORDER BY CASE WHEN name = 'HG Radheshyam Das' THEN 0 ELSE 1 END, name ASC
          )::smallint,
          name
        FROM (
          SELECT DISTINCT TRIM(speaker) AS name
          FROM rsp.recordings
          WHERE speaker IS NOT NULL AND TRIM(speaker) != ''
        ) t
        ON CONFLICT (id) DO NOTHING;
      `);
      speakersRes = await query("SELECT id, name FROM prod.speakers ORDER BY name ASC;");
      seededAny = true;
    } catch (err) {
      console.error("[fetchAndEnsureDictionaries] Failed to seed speakers:", err);
    }
  }

  if (venuesRes.rows.length === 0) {
    try {
      await query(`
        INSERT INTO prod.venues (name)
        SELECT DISTINCT TRIM(venue) AS name
        FROM rsp.recordings
        WHERE venue IS NOT NULL AND TRIM(venue) != ''
        ORDER BY name ASC;
      `);
      venuesRes = await query("SELECT id, name FROM prod.venues ORDER BY name ASC;");
      seededAny = true;
    } catch (err) {
      console.error("[fetchAndEnsureDictionaries] Failed to seed venues:", err);
    }
  }

  if (eventsRes.rows.length === 0) {
    try {
      await query(`
        INSERT INTO prod.events (id, name, short_name)
        SELECT id::smallint, name, shortname
        FROM rsp.events
        WHERE name IS NOT NULL AND TRIM(name) != ''
        ON CONFLICT (id) DO NOTHING;
      `);
      eventsRes = await query("SELECT id, name, short_name FROM prod.events ORDER BY name ASC;");
      seededAny = true;
    } catch (err) {
      console.error("[fetchAndEnsureDictionaries] Failed to seed events:", err);
    }
  }

  if (seededAny) {
    try {
      await query(`
        INSERT INTO prod.sync_meta (id, updated_at)
        VALUES ('speakers', NOW()), ('venues', NOW()), ('events', NOW())
        ON CONFLICT (id) DO UPDATE SET updated_at = NOW();
      `);
    } catch {
      // ignore sync_meta update failures
    }
  }

  return {
    speakers: speakersRes.rows.map((r: { id: string | number; name: string }) => ({
      id: Number(r.id),
      name: String(r.name || ""),
    })),
    languages: languagesRes.rows.map(
      (r: { id: string | number; name: string; native_name?: string | null }) => ({
        id: Number(r.id),
        name: String(r.name || ""),
        native_name: r.native_name ? String(r.native_name) : null,
      }),
    ),
    contentTypes: contentTypesRes.rows.map(
      (r: { id: string | number; name: string }) => ({
        id: Number(r.id),
        name: String(r.name || ""),
      }),
    ),
    venues: venuesRes.rows.map((r: { id: string | number; name: string }) => ({
      id: Number(r.id),
      name: String(r.name || ""),
    })),
    events: eventsRes.rows.map(
      (r: { id: string | number; name: string; short_name?: string | null }) => ({
        id: Number(r.id),
        name: String(r.name || ""),
        short_name: r.short_name ? String(r.short_name) : null,
      }),
    ),
  };
};
