"use server";

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { verifyAdmin } from "@/lib/auth-utils";
import { query } from "@/lib/db";
import {
  createDriveResumableUploadSession,
  resolvePhotoAlbumFolderId,
  trashDriveItemDirect,
} from "@/lib/gdrive-service";
import { ensurePhotoGalleryTables } from "@/lib/photo-gallery-db";
import type {
  PhotoAlbum,
  PhotoAlbumImage,
  PhotoGalleryListResult,
} from "@/types/photo-gallery";

export interface PhotoAlbumQueryParams {
  search?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

const VALID_PAGE_SIZES = new Set([10, 30, 50]);
const PHOTO_GALLERY_CACHE_TAG = "photo-gallery";

const fetchPhotoAlbumsUncached = async (
  params: PhotoAlbumQueryParams = {},
): Promise<PhotoGalleryListResult> => {
  await ensurePhotoGalleryTables();

  const search = params.search?.trim() || "";
  const fromDate = params.fromDate?.trim() || "";
  const toDate = params.toDate?.trim() || "";
  const pageSize = VALID_PAGE_SIZES.has(Number(params.pageSize))
    ? Number(params.pageSize)
    : 10;
  const page = Math.max(1, Number(params.page) || 1);

  const conditions: string[] = [];
  const values: unknown[] = [];

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(a.title ILIKE $${idx} OR COALESCE(a.location, '') ILIKE $${idx} OR COALESCE(a.description, '') ILIKE $${idx})`,
    );
  }
  if (fromDate) {
    values.push(fromDate);
    conditions.push(`a.event_date >= $${values.length}::date`);
  }
  if (toDate) {
    values.push(toDate);
    conditions.push(`a.event_date <= $${values.length}::date`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM rsp.photo_albums a ${whereClause};`,
    values,
  );
  const total = Number(countRes.rows[0]?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const albumsRes = await query(
    `SELECT
       a.id,
       a.title,
       TO_CHAR(a.event_date, 'YYYY-MM-DD') AS event_date,
       a.location,
       a.description,
       a.gdrive_folder_id,
       a.created_at,
       a.updated_at
     FROM rsp.photo_albums a
     ${whereClause}
     ORDER BY a.event_date DESC, a.id DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2};`,
    [...values, pageSize, offset],
  );

  const albumIds = albumsRes.rows.map((r) => Number(r.id));
  const imagesByAlbum = new Map<number, PhotoAlbumImage[]>();

  if (albumIds.length > 0) {
    const imgRes = await query(
      `SELECT id, album_id, gdrive_file_id, file_name, mime_type, size_bytes, order_ind, created_at
       FROM rsp.photo_album_images
       WHERE album_id = ANY($1::int[])
       ORDER BY created_at DESC, order_ind DESC, id DESC;`,
      [albumIds],
    );

    for (const row of imgRes.rows) {
      const aid = Number(row.album_id);
      const list = imagesByAlbum.get(aid) || [];
      list.push({
        id: Number(row.id),
        album_id: aid,
        gdrive_file_id: String(row.gdrive_file_id),
        file_name: String(row.file_name),
        mime_type: row.mime_type ? String(row.mime_type) : null,
        size_bytes: row.size_bytes != null ? Number(row.size_bytes) : null,
        order_ind: Number(row.order_ind || 0),
        created_at: new Date(row.created_at).toISOString(),
      });
      imagesByAlbum.set(aid, list);
    }
  }

  const albums: PhotoAlbum[] = albumsRes.rows.map((r) => {
    const id = Number(r.id);
    const images = imagesByAlbum.get(id) || [];
    return {
      id,
      title: String(r.title),
      event_date: String(r.event_date),
      location: r.location ? String(r.location) : null,
      description: r.description ? String(r.description) : null,
      gdrive_folder_id: r.gdrive_folder_id ? String(r.gdrive_folder_id) : null,
      created_at: new Date(r.created_at).toISOString(),
      updated_at: new Date(r.updated_at).toISOString(),
      images,
      image_count: images.length,
    };
  });

  return {
    albums,
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
};

export const getPhotoAlbums = async (
  params: PhotoAlbumQueryParams = {},
): Promise<PhotoGalleryListResult> => {
  const key = JSON.stringify({
    search: params.search?.trim() || "",
    fromDate: params.fromDate?.trim() || "",
    toDate: params.toDate?.trim() || "",
    page: Math.max(1, Number(params.page) || 1),
    pageSize: VALID_PAGE_SIZES.has(Number(params.pageSize))
      ? Number(params.pageSize)
      : 10,
  });
  const cached = unstable_cache(
    () => fetchPhotoAlbumsUncached(params),
    ["photo-albums-list", key],
    { tags: [PHOTO_GALLERY_CACHE_TAG], revalidate: 259200 },
  );
  return cached();
};

const fetchPhotoAlbumByIdUncached = async (
  id: number,
): Promise<PhotoAlbum | null> => {
  if (!Number.isInteger(id) || id <= 0) return null;
  await ensurePhotoGalleryTables();

  const albumRes = await query(
    `SELECT
       id,
       title,
       TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date,
       location,
       description,
       gdrive_folder_id,
       created_at,
       updated_at
     FROM rsp.photo_albums
     WHERE id = $1
     LIMIT 1;`,
    [id],
  );

  if (albumRes.rows.length === 0) return null;
  const r = albumRes.rows[0];

  const imgRes = await query(
    `SELECT id, album_id, gdrive_file_id, file_name, mime_type, size_bytes, order_ind, created_at
     FROM rsp.photo_album_images
     WHERE album_id = $1
     ORDER BY created_at DESC, order_ind DESC, id DESC;`,
    [id],
  );

  const images: PhotoAlbumImage[] = imgRes.rows.map((row) => ({
    id: Number(row.id),
    album_id: Number(row.album_id),
    gdrive_file_id: String(row.gdrive_file_id),
    file_name: String(row.file_name),
    mime_type: row.mime_type ? String(row.mime_type) : null,
    size_bytes: row.size_bytes != null ? Number(row.size_bytes) : null,
    order_ind: Number(row.order_ind || 0),
    created_at: new Date(row.created_at).toISOString(),
  }));

  return {
    id: Number(r.id),
    title: String(r.title),
    event_date: String(r.event_date),
    location: r.location ? String(r.location) : null,
    description: r.description ? String(r.description) : null,
    gdrive_folder_id: r.gdrive_folder_id ? String(r.gdrive_folder_id) : null,
    created_at: new Date(r.created_at).toISOString(),
    updated_at: new Date(r.updated_at).toISOString(),
    images,
    image_count: images.length,
  };
};

export const getPhotoAlbumById = async (
  id: number,
): Promise<PhotoAlbum | null> => {
  if (!Number.isInteger(id) || id <= 0) return null;
  const cached = unstable_cache(
    () => fetchPhotoAlbumByIdUncached(id),
    ["photo-album-detail", String(id)],
    { tags: [PHOTO_GALLERY_CACHE_TAG], revalidate: 259200 },
  );
  return cached();
};

export const preparePhotoAlbumDriveFolder = async (
  eventDate: string,
  title: string,
  existingFolderId?: string | null,
  location?: string | null,
): Promise<{ folderId: string }> => {
  await verifyAdmin();
  const folderId = await resolvePhotoAlbumFolderId(
    eventDate,
    title,
    existingFolderId,
    location,
  );
  return { folderId };
};

export const getPhotoUploadSessionUrl = async (
  fileName: string,
  mimeType: string,
  origin: string,
  folderId: string,
): Promise<{ sessionUrl: string; uniqueFileName: string }> => {
  await verifyAdmin();
  return createDriveResumableUploadSession(
    fileName,
    mimeType,
    origin,
    folderId,
  );
};

export const getBatchPhotoUploadSessionUrls = async (
  files: { fileName: string; mimeType: string }[],
  origin: string,
  folderId: string,
): Promise<{ sessionUrl: string; uniqueFileName: string }[]> => {
  await verifyAdmin();
  return Promise.all(
    files.map((f) =>
      createDriveResumableUploadSession(
        f.fileName,
        f.mimeType || "image/jpeg",
        origin,
        folderId,
      ),
    ),
  );
};

export interface UploadedPhotoInput {
  gdrive_file_id: string;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
}

export const createPhotoAlbum = async (input: {
  title: string;
  event_date: string;
  location?: string | null;
  description?: string | null;
  gdrive_folder_id?: string | null;
  images: UploadedPhotoInput[];
}): Promise<{ success: boolean; albumId: number }> => {
  await verifyAdmin();
  await ensurePhotoGalleryTables();

  const title = input.title.trim();
  if (!title) throw new Error("Event title is required.");
  if (!input.event_date) throw new Error("Event date is required.");

  const folderId =
    input.gdrive_folder_id ||
    (await resolvePhotoAlbumFolderId(
      input.event_date,
      title,
      null,
      input.location,
    ));

  const albumRes = await query(
    `INSERT INTO rsp.photo_albums (title, event_date, location, description, gdrive_folder_id)
     VALUES ($1, $2::date, $3, $4, $5)
     RETURNING id;`,
    [
      title,
      input.event_date,
      input.location?.trim() || null,
      input.description?.trim() || null,
      folderId,
    ],
  );
  const albumId = Number(albumRes.rows[0].id);

  for (let i = 0; i < input.images.length; i++) {
    const img = input.images[i];
    await query(
      `INSERT INTO rsp.photo_album_images (album_id, gdrive_file_id, file_name, mime_type, size_bytes, order_ind)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        albumId,
        img.gdrive_file_id,
        img.file_name,
        img.mime_type || "image/jpeg",
        img.size_bytes ?? null,
        i,
      ],
    );
  }

  revalidateTag(PHOTO_GALLERY_CACHE_TAG, {});
  revalidatePath("/photo-gallery");
  return { success: true, albumId };
};

export const updatePhotoAlbum = async (
  id: number,
  input: {
    title: string;
    event_date: string;
    location?: string | null;
    description?: string | null;
    newImages?: UploadedPhotoInput[];
    removedImageIds?: number[];
  },
): Promise<{ success: boolean }> => {
  await verifyAdmin();
  await ensurePhotoGalleryTables();

  const existing = await getPhotoAlbumById(id);
  if (!existing) throw new Error("Photo album not found.");

  const title = input.title.trim();
  if (!title) throw new Error("Event title is required.");
  if (!input.event_date) throw new Error("Event date is required.");

  let folderId = existing.gdrive_folder_id;
  if (
    title !== existing.title ||
    input.event_date !== existing.event_date ||
    (input.location?.trim() || null) !== (existing.location || null) ||
    !folderId
  ) {
    folderId = await resolvePhotoAlbumFolderId(
      input.event_date,
      title,
      folderId,
      input.location,
    );
  }

  await query(
    `UPDATE rsp.photo_albums
     SET title = $1,
         event_date = $2::date,
         location = $3,
         description = $4,
         gdrive_folder_id = $5,
         updated_at = NOW()
     WHERE id = $6;`,
    [
      title,
      input.event_date,
      input.location?.trim() || null,
      input.description?.trim() || null,
      folderId,
      id,
    ],
  );

  if (input.removedImageIds && input.removedImageIds.length > 0) {
    const toRemove = await query(
      `SELECT id, gdrive_file_id FROM rsp.photo_album_images
       WHERE album_id = $1 AND id = ANY($2::int[]);`,
      [id, input.removedImageIds],
    );
    for (const row of toRemove.rows) {
      try {
        await trashDriveItemDirect(String(row.gdrive_file_id));
      } catch (err) {
        console.warn("[photo-gallery] Could not trash Drive image:", err);
      }
    }
    await query(
      `DELETE FROM rsp.photo_album_images WHERE album_id = $1 AND id = ANY($2::int[]);`,
      [id, input.removedImageIds],
    );
  }

  if (input.newImages && input.newImages.length > 0) {
    const maxOrderRes = await query(
      `SELECT COALESCE(MAX(order_ind), -1)::int AS max_order FROM rsp.photo_album_images WHERE album_id = $1;`,
      [id],
    );
    let nextOrder = Number(maxOrderRes.rows[0]?.max_order ?? -1) + 1;
    for (const img of input.newImages) {
      await query(
        `INSERT INTO rsp.photo_album_images (album_id, gdrive_file_id, file_name, mime_type, size_bytes, order_ind)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          id,
          img.gdrive_file_id,
          img.file_name,
          img.mime_type || "image/jpeg",
          img.size_bytes ?? null,
          nextOrder++,
        ],
      );
    }
  }

  revalidateTag(PHOTO_GALLERY_CACHE_TAG, {});
  revalidatePath("/photo-gallery");
  revalidatePath(`/photo-gallery/${id}`);
  return { success: true };
};

export const deletePhotoAlbum = async (
  id: number,
): Promise<{ success: boolean }> => {
  await verifyAdmin();
  await ensurePhotoGalleryTables();

  const existing = await getPhotoAlbumById(id);
  if (!existing) return { success: true };

  if (existing.gdrive_folder_id) {
    try {
      await trashDriveItemDirect(existing.gdrive_folder_id);
    } catch (err) {
      console.warn("[photo-gallery] Could not trash Drive folder:", err);
    }
  }

  await query(`DELETE FROM rsp.photo_albums WHERE id = $1;`, [id]);

  revalidateTag(PHOTO_GALLERY_CACHE_TAG, {});
  revalidatePath("/photo-gallery");
  revalidatePath(`/photo-gallery/${id}`);
  return { success: true };
};
