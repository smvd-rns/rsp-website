"use server";

import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import {
  clearTrashService,
  deleteRecordingPermanently,
  listTrashArchiveItems,
  moveTrashArchiveItemToDriveTrash,
  restoreTrashArchiveItem,
  type TrashArchiveRow,
} from "@/lib/upload-service";
import type { Category, EnrichedRecording } from "@/types";

import { deleteCategoryWithContents } from "./category-actions";

export const getTrashDataAction = async (): Promise<{
  categories: Category[];
  recordings: EnrichedRecording[];
  archiveItems: TrashArchiveRow[];
  initialized: boolean;
}> => {
  await verifyAdmin();

  // 1. Ensure root trash category exists (id = 1 or url_path = 'trash')
  const rootRes = await query(
    `SELECT id, name, path, url_path, orderind, allowed_roles
     FROM rsp.categories
     WHERE id = 1 OR url_path = 'trash'
     LIMIT 1;`
  );
  let trashCatId = 1;
  if (rootRes.rows.length === 0) {
    const insertRoot = await query(
      `INSERT INTO rsp.categories (id, name, path, url_path, orderind, allowed_roles)
       VALUES (1, 'Trash', '', 'trash', 9999, '{1}')
       ON CONFLICT (id) DO UPDATE SET url_path = 'trash', name = 'Trash'
       RETURNING id;`
    );
    trashCatId = Number(insertRoot.rows[0].id);
  } else {
    trashCatId = Number(rootRes.rows[0].id);
  }

  // 2. Fetch soft-deleted categories
  const catRes = await query(
    `SELECT id, name, img, image_url, path, url_path, orderind, parentid, allowed_roles
     FROM rsp.categories
     WHERE (path = $1 OR path LIKE $2 OR url_path LIKE 'trash.%' OR parentid = $3)
       AND id != $3
     ORDER BY id DESC;`,
    [String(trashCatId), `${trashCatId}.%`, trashCatId]
  );

  const categories: Category[] = catRes.rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    img: row.img ? Number(row.img) : null,
    image_url: (row.image_url as string) || null,
    path: (row.path as string) || "",
    url_path: (row.url_path as string) || "",
    order_ind: Number(row.orderind || 0),
    parent_id: row.parentid ? Number(row.parentid) : null,
    parentid: row.parentid ? Number(row.parentid) : null,
    allowed_roles: Array.isArray(row.allowed_roles)
      ? (row.allowed_roles as number[]).map(Number)
      : [1],
  }));

  // 3. Fetch soft-deleted recordings (parentid = trashCatId)
  const recRes = await query(
    `SELECT r.id, r.name, r.recdatetime, r.language, r.venue, r.speaker, r.audioid, r.videoid, r.orderind, r.parentid, r.comment, r.gdriveid
     FROM rsp.recordings r
     WHERE r.parentid = $1
     ORDER BY r.id DESC;`,
    [trashCatId]
  );

  const recIds = recRes.rows.map((r) => r.id);
  const materialsMap = new Map<string, any[]>();
  if (recIds.length > 0) {
    const matRes = await query(
      `SELECT id, name, recordingid, gdriveid, type
       FROM rsp.materials
       WHERE recordingid = ANY($1::bigint[]);`,
      [recIds]
    );
    matRes.rows.forEach((m) => {
      const recId = String(m.recordingid);
      if (!materialsMap.has(recId)) materialsMap.set(recId, []);
      materialsMap.get(recId)!.push(m);
    });
  }

  const recordings: EnrichedRecording[] = recRes.rows.map((row) => {
    const isoDate = row.recdatetime ? new Date(row.recdatetime).toISOString() : null;
    const mats = (materialsMap.get(String(row.id)) || []).map((m) => ({
      id: Number(m.id),
      name: m.name,
      recording_id: Number(row.id),
      type: m.type || (m.name.endsWith(".pdf") ? "pdf" : m.name.endsWith(".pptx") ? "pptx" : "doc"),
      uri: m.gdriveid || "",
      size: "1 MB",
      order_ind: 0,
      created_at: null,
      updated_at: null,
    }));

    return {
      id: Number(row.id),
      name: row.name,
      recdatetime: isoDate,
      recorded_at: isoDate,
      created_at: isoDate,
      updated_at: null,
      language: row.language || "English",
      venue: row.venue || "NVCC",
      speaker: row.speaker || "Radheshyam Das",
      audio_id: row.audioid || null,
      audioid: row.audioid || null,
      video_id: row.videoid || null,
      videoid: row.videoid || null,
      yt_id: row.videoid || null,
      order_ind: Number(row.orderind || 0),
      category_id: Number(row.parentid),
      parentid: Number(row.parentid),
      comment: (row.comment as string) || null,
      gdrive_id: (row.gdriveid as string) || null,
      materials: mats,
      allowed_roles: [1],
      path: "",
      event_id: null,
      size: null,
      type_id: null,
      speaker_ids: [],
      lang_ids: [],
      venues_id: null,
    } as unknown as EnrichedRecording;
  });

  let archiveItems: TrashArchiveRow[] = [];
  try {
    archiveItems = await listTrashArchiveItems();
  } catch {
    archiveItems = [];
  }

  return {
    categories,
    recordings,
    archiveItems,
    initialized: true,
  };
};

export const deleteCategoryPermanentlyAction = async (id: number) => {
  await verifyAdmin();

  if (id === 1) {
    throw new Error("Root trash category cannot be deleted.");
  }

  const res = await deleteCategoryWithContents(id, { permanent: true });
  return { success: res.success };
};

export const deleteRecordingPermanentlyAction = async (id: number) => {
  await verifyAdmin();

  return deleteRecordingPermanently(id);
};

export const clearTrashAction = async () => {
  await verifyAdmin();

  return clearTrashService();
};

export const restoreArchiveItemAction = async (archiveId: number) => {
  await verifyAdmin();
  return restoreTrashArchiveItem(archiveId);
};

export const moveArchiveItemToDriveTrashAction = async (archiveId: number) => {
  await verifyAdmin();
  return moveTrashArchiveItemToDriveTrash(archiveId);
};
