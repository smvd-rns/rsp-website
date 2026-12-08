import { query } from "./db";
import {
  createDriveResumableUploadSession,
  deleteDriveItemDirect,
  getCategoryNameSegments,
  getDrivePathSegmentsFromRoot,
  getOrCreateAudioRootFolder,
  getOrCreateImagesFolder,
  getOrCreateQueryAttachmentsFolder,
  getOrCreateVideoRootFolder,
  getRecordingRecFolderId,
  moveFileToFolder,
  moveItemToTrashPath,
  renameDriveItem,
  resolveActivePathFolderId,
  resolveCategoryDualFolderIds,
  resolveRecordingDualFolderIds,
  trashDriveItemDirect,
  untrashDriveItemDirect,
} from "./gdrive-service";
import { generateM2MToken } from "./jwt";

export interface SyncCategoryFoldersRequest {
  id: number;
  parent_id?: number;
  name: string;
  nameChanged?: boolean;
  parentChanged?: boolean;
  existingFolderId?: string | null;
  existingVideoFolderId?: string | null;
}

export interface SyncCategoryFoldersResponse {
  success: boolean;
  metadata: {
    folderId: string;
    videoFolderId: string;
  };
}

export interface ProcessRecordingUploadsRequest {
  recordingId: number;
  categoryId: number;
  videoGdriveId?: string;
  audios: {
    id: string;
    fileName: string;
    mimeType: string;
    deleted?: boolean;
  }[];
  materials: {
    id: string;
    fileName: string;
    mimeType: string;
    deleted?: boolean;
    is_generic?: boolean;
  }[];
}

export interface ProcessRecordingUploadsResponse {
  success: boolean;
  error?: string;
  metadata: {
    folderId: string;
    videoFolderId: string;
    audios?: {
      id: string;
      fileName: string;
      mimeType: string;
    }[];
    materials?: {
      id: string;
      fileName: string;
      mimeType: string;
    }[];
  };
}

export interface ClearTrashResponse {
  success: boolean;
  deletedDriveCount?: number;
  deletedRecordingsCount?: number;
  deletedCategoriesCount?: number;
  failedDriveItems?: Array<{ id: string; name: string; error: string }>;
}

const isGoogleDriveDirectEnabled = (): boolean => {
  return Boolean(
    (process.env.GOOGLE_REFRESH_TOKEN || process.env.REFRESH_TOKEN) &&
      (process.env.GOOGLE_CLIENT_ID || process.env.CLIENT_ID) &&
      (process.env.GOOGLE_CLIENT_SECRET || process.env.CLIENT_SECRET),
  );
};

const callUploadService = async <T>(
  path: string,
  options: RequestInit = {},
): Promise<T> => {
  const endpoint = process.env.UPLOAD_SERVICE_ENDPOINT;
  if (!endpoint) {
    console.error(
      "[upload-service] UPLOAD_SERVICE_ENDPOINT is missing from environment variables.",
    );
    throw new Error("UPLOAD_SERVICE_ENDPOINT is not configured.");
  }

  const token = await generateM2MToken();
  const url = `${endpoint.replace(/\/$/, "")}${path}`;

  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
    });
  } catch (fetchErr) {
    console.error(
      `[upload-service] fetch to ${url} failed with error:`,
      fetchErr,
    );
    throw fetchErr;
  }

  if (!res.ok) {
    const errText = await res.text();
    console.error(`[upload-service] Error (${res.status}): ${errText}`);
    throw new Error(`Upload service error (${res.status}): ${errText}`);
  }

  return (await res.json()) as T;
};

export const createResumableSession = async (
  fileName: string,
  mimeType: string,
  origin?: string,
  categoryId?: number,
  folderId?: string,
): Promise<{ sessionUrl: string; uniqueFileName: string }> => {
  if (isGoogleDriveDirectEnabled()) {
    let targetFolderId: string | undefined = folderId;
    if (!targetFolderId) {
      if (categoryId) {
        const dualFolders = await resolveCategoryDualFolderIds(categoryId);
        targetFolderId = dualFolders.folderId;
      } else {
        targetFolderId = await getOrCreateAudioRootFolder();
      }
    }
    return createDriveResumableUploadSession(
      fileName,
      mimeType,
      origin,
      targetFolderId,
    );
  }

  return callUploadService<{ sessionUrl: string; uniqueFileName: string }>(
    "/api/files/upload-session",
    {
      method: "POST",
      body: JSON.stringify({ fileName, mimeType, origin }),
    },
  );
};

export const createQueryAttachmentUploadSession = async (
  fileName: string,
  mimeType: string,
  origin?: string,
): Promise<{ sessionUrl: string; uniqueFileName: string }> => {
  if (isGoogleDriveDirectEnabled()) {
    const folderId = await getOrCreateQueryAttachmentsFolder();
    return createDriveResumableUploadSession(
      fileName,
      mimeType,
      origin,
      folderId,
    );
  }

  return callUploadService<{ sessionUrl: string; uniqueFileName: string }>(
    "/api/files/query-attachment-session",
    {
      method: "POST",
      body: JSON.stringify({ fileName, mimeType, origin }),
    },
  );
};

export const resolveQueryAttachmentFileId = async (
  fileName: string,
): Promise<{ fileId: string | null }> => {
  if (isGoogleDriveDirectEnabled()) {
    try {
      const folderId = await getOrCreateQueryAttachmentsFolder();
      const safeName = fileName.replace(/'/g, "\\'");
      const query = `name = '${safeName}' and '${folderId}' in parents and trashed = false`;
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        query,
      )}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

      const token = await (
        await import("./gdrive-service")
      ).getGoogleDriveAccessToken();
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.files && data.files.length > 0) {
          return { fileId: data.files[0].id };
        }
      }
    } catch (err) {
      console.warn(
        "[upload-service] Error resolving query attachment file id:",
        err,
      );
    }
    return { fileId: null };
  }

  return callUploadService<{ fileId: string | null }>(
    "/api/files/resolve-query-attachment",
    {
      method: "POST",
      body: JSON.stringify({ fileName }),
    },
  );
};

export const createImageUploadSession = async (
  fileName: string,
  mimeType: string,
  origin?: string,
): Promise<{ sessionUrl: string }> => {
  if (isGoogleDriveDirectEnabled()) {
    const folderId = await getOrCreateImagesFolder();
    const res = await createDriveResumableUploadSession(
      fileName,
      mimeType,
      origin,
      folderId,
    );
    return { sessionUrl: res.sessionUrl };
  }

  return callUploadService<{ sessionUrl: string }>("/api/files/image-session", {
    method: "POST",
    body: JSON.stringify({ fileName, mimeType, origin }),
  });
};

export const syncCategoryFolders = async (
  data: SyncCategoryFoldersRequest,
): Promise<SyncCategoryFoldersResponse> => {
  if (isGoogleDriveDirectEnabled()) {
    try {
      let folderId = data.existingFolderId;
      let videoFolderId = data.existingVideoFolderId;

      // Only resolve from hierarchy if existing folder IDs are not known
      if (!folderId || !videoFolderId) {
        const dual = await resolveCategoryDualFolderIds(data.id);
        folderId = folderId || dual.folderId;
        videoFolderId = videoFolderId || dual.videoFolderId;
      }

      // If category name changed, rename the EXISTING folders in both Radheshyam Das & Radheshyam Das Videos
      if (data.nameChanged && data.name) {
        if (folderId) await renameDriveItem(folderId, data.name);
        if (videoFolderId) await renameDriveItem(videoFolderId, data.name);
      }

      // If category parent changed, move the EXISTING folders in both trees (to new parent or to root)
      if (data.parentChanged) {
        if (data.parent_id) {
          const parentDual = await resolveCategoryDualFolderIds(data.parent_id);
          if (folderId && parentDual.folderId) {
            await moveFileToFolder(folderId, parentDual.folderId);
          }
          if (videoFolderId && parentDual.videoFolderId) {
            await moveFileToFolder(videoFolderId, parentDual.videoFolderId);
          }
        } else {
          const rootAudioId = await getOrCreateAudioRootFolder();
          const rootVideoId = await getOrCreateVideoRootFolder();
          if (folderId && rootAudioId) {
            await moveFileToFolder(folderId, rootAudioId);
          }
          if (videoFolderId && rootVideoId) {
            await moveFileToFolder(videoFolderId, rootVideoId);
          }
        }
      }

      return {
        success: true,
        metadata: {
          folderId: folderId || "",
          videoFolderId: videoFolderId || "",
        },
      };
    } catch (err) {
      console.error(
        `[upload-service] Direct syncCategoryFolders error for ${data.id}:`,
        err,
      );
      return {
        success: false,
        metadata: {
          folderId: "",
          videoFolderId: "",
        },
      };
    }
  }

  return callUploadService<SyncCategoryFoldersResponse>(
    "/api/categories/sync-folders",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
};

export const prepareRecordingFolders = async (
  categoryId: number,
  title: string,
  existingFolderId?: string | null,
) => {
  if (isGoogleDriveDirectEnabled()) {
    return resolveRecordingDualFolderIds(categoryId, title, existingFolderId);
  }
  return { folderId: "", videoFolderId: "" };
};

export const processRecordingUploads = async (
  data: ProcessRecordingUploadsRequest,
): Promise<ProcessRecordingUploadsResponse> => {
  if (isGoogleDriveDirectEnabled()) {
    try {
      let recordingName = "";
      let existingGdriveId: string | null = null;
      let existingVideoGdriveId: string | null = null;

      if (data.recordingId) {
        const recRes = await query(
          "SELECT name, gdriveid, videogdriveid FROM rsp.recordings WHERE id = $1 LIMIT 1;",
          [data.recordingId],
        );
        if (recRes.rows.length > 0) {
          recordingName = recRes.rows[0].name || "";
          existingGdriveId = recRes.rows[0].gdriveid || null;
          existingVideoGdriveId = recRes.rows[0].videogdriveid || null;
        }
      }

      const { folderId, videoFolderId } = await resolveRecordingDualFolderIds(
        data.categoryId,
        recordingName || `rec_${data.recordingId}`,
        existingGdriveId,
        existingVideoGdriveId,
      );

      // Save folder IDs on rsp.recordings
      if (data.recordingId && folderId) {
        await query(
          "UPDATE rsp.recordings SET gdriveid = $1, videogdriveid = COALESCE($2, videogdriveid) WHERE id = $3;",
          [folderId, videoFolderId || null, data.recordingId],
        );
      }

      // Move and rename audio files into rec_<title> folder inside Radheshyam Das, or trash if deleted
      for (const aud of data.audios || []) {
        if (aud.id && !aud.id.startsWith("http")) {
          if (aud.deleted) {
            try {
              await trashDriveItemDirect(aud.id);
            } catch (tErr) {
              console.warn(
                `[upload-service] Could not trash audio ${aud.id} in Google Drive:`,
                tErr,
              );
            }
          } else {
            await moveFileToFolder(aud.id, folderId);
            if (aud.fileName) {
              try {
                await renameDriveItem(aud.id, aud.fileName);
              } catch (renameErr) {
                console.warn(
                  `[upload-service] Could not rename audio file ${aud.id} on Google Drive:`,
                  renameErr,
                );
              }
            }
          }
        }
      }

      const audioIds = new Set(
        (data.audios || []).map((a) => a.id).filter(Boolean),
      );

      // Rename recording folders if title changed and folder already exists
      if (
        recordingName &&
        existingGdriveId &&
        folderId &&
        !audioIds.has(folderId)
      ) {
        const cleanTitle = recordingName.trim().replace(/[/\\?%*:|"<>]/g, " ");
        try {
          await renameDriveItem(folderId, `rec_${cleanTitle}`);
        } catch (fErr) {
          console.warn("[upload-service] Could not rename rec folder:", fErr);
        }
      }
      if (
        recordingName &&
        existingVideoGdriveId &&
        videoFolderId &&
        videoFolderId !== data.videoGdriveId
      ) {
        const cleanTitle = recordingName.trim().replace(/[/\\?%*:|"<>]/g, " ");
        try {
          await renameDriveItem(videoFolderId, `rec_${cleanTitle}`);
        } catch (vfErr) {
          console.warn(
            "[upload-service] Could not rename rec video folder:",
            vfErr,
          );
        }
      }

      // Move material files into rec_<title> folder inside Radheshyam Das, or trash if deleted
      for (const mat of data.materials || []) {
        if (mat.id && !mat.id.startsWith("http")) {
          if (mat.deleted) {
            try {
              await trashDriveItemDirect(mat.id);
            } catch (tErr) {
              console.warn(
                `[upload-service] Could not trash material ${mat.id} in Google Drive:`,
                tErr,
              );
            }
          } else {
            try {
              await moveFileToFolder(mat.id, folderId);
            } catch (mErr) {
              console.warn(
                `[upload-service] Could not move material ${mat.id} in Google Drive:`,
                mErr,
              );
            }
          }
        }
      }

      // Move video file into rec_<title> folder inside Radheshyam Das Videos if present
      // Skip when data.videoGdriveId is the rec_* video folder itself (already resolved/moved above)
      if (
        data.videoGdriveId &&
        videoFolderId &&
        !data.videoGdriveId.startsWith("http") &&
        data.videoGdriveId !== existingVideoGdriveId &&
        data.videoGdriveId !== videoFolderId
      ) {
        try {
          await moveFileToFolder(data.videoGdriveId, videoFolderId);
        } catch (vErr) {
          console.warn(
            `[upload-service] Could not move video ${data.videoGdriveId} in Google Drive:`,
            vErr,
          );
        }
      }

      return {
        success: true,
        metadata: {
          folderId,
          videoFolderId,
          audios: data.audios,
          materials: data.materials,
        },
      };
    } catch (err) {
      console.error(
        "[upload-service] Direct processRecordingUploads error:",
        err,
      );
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
        metadata: {
          folderId: "",
          videoFolderId: "",
        },
      };
    }
  }

  return callUploadService<ProcessRecordingUploadsResponse>(
    "/api/recordings/process",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
};

export const trashCategory = async (id: number) => {
  if (isGoogleDriveDirectEnabled()) {
    // Soft-delete keeps the folder in its original Google Drive location
    return { success: true };
  }

  return callUploadService(`/api/categories/trash`, {
    method: "POST",
    body: JSON.stringify({ id }),
  });
};

export const untrashCategory = async (id: number) => {
  if (isGoogleDriveDirectEnabled()) {
    return { success: true };
  }

  return callUploadService(`/api/categories/untrash`, {
    method: "POST",
    body: JSON.stringify({ id }),
  });
};

export const trashRecording = async (id: number) => {
  if (isGoogleDriveDirectEnabled()) {
    return { success: true };
  }

  return callUploadService(`/api/recordings/trash`, {
    method: "POST",
    body: JSON.stringify({ id }),
  });
};

export const untrashRecording = async (id: number) => {
  if (isGoogleDriveDirectEnabled()) {
    return { success: true };
  }

  return callUploadService(`/api/recordings/untrash`, {
    method: "POST",
    body: JSON.stringify({ id }),
  });
};

export const trashDriveItem = async (
  id: string,
): Promise<{ success: boolean }> => {
  if (isGoogleDriveDirectEnabled()) {
    return trashDriveItemDirect(id);
  }

  return callUploadService<{ success: boolean }>(`/api/files/${id}/trash`, {
    method: "POST",
  });
};

export const untrashDriveItem = async (
  id: string,
): Promise<{ success: boolean }> => {
  if (isGoogleDriveDirectEnabled()) {
    return untrashDriveItemDirect(id);
  }

  return callUploadService<{ success: boolean }>(`/api/files/${id}/untrash`, {
    method: "POST",
  });
};

export const deleteDriveFolder = async (
  id: string,
): Promise<{ success: boolean }> => {
  if (isGoogleDriveDirectEnabled()) {
    return deleteDriveItemDirect(id);
  }

  return callUploadService<{ success: boolean }>(`/api/folders/${id}`, {
    method: "DELETE",
  });
};

export interface TrashArchiveRow {
  id: number;
  entity_type: "recording" | "category";
  original_id: number;
  title: string;
  original_category_id: number | null;
  original_path_names: string[];
  drive_folder_id: string | null;
  drive_file_ids: string[];
  payload: Record<string, unknown>;
  archived_at: string;
}

export const ensureTrashArchiveTable = async (): Promise<void> => {
  await query(`
    CREATE TABLE IF NOT EXISTS rsp.trash_archive (
      id BIGSERIAL PRIMARY KEY,
      entity_type TEXT NOT NULL,
      original_id BIGINT NOT NULL,
      title TEXT NOT NULL,
      original_category_id BIGINT,
      original_path_names TEXT[] NOT NULL DEFAULT '{}',
      drive_folder_id TEXT,
      drive_file_ids TEXT[] NOT NULL DEFAULT '{}',
      payload JSONB NOT NULL,
      archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
};

export const deleteCategoryPermanently = async (
  id: number,
  preResolvedFolders?: { folderId?: string | null; videoFolderId?: string | null },
  archiveContext?: {
    category?: Record<string, unknown>;
    descendants?: Record<string, unknown>[];
    recordings?: Record<string, unknown>[];
    materials?: Record<string, unknown>[];
  },
): Promise<{ success: boolean }> => {
  const catRow =
    archiveContext?.category ||
    (
      await query(
        "SELECT * FROM rsp.categories WHERE id = $1 LIMIT 1;",
        [id],
      )
    ).rows[0];

  const origParentId = catRow?.parentid ? Number(catRow.parentid) : null;
  let pathSegments =
    origParentId && origParentId > 1
      ? await getCategoryNameSegments(origParentId)
      : [];

  let movedFolderId: string | null = preResolvedFolders?.folderId || (catRow?.gdriveid as string | null) || null;
  const movedExtraIds: string[] = [];
  const videoFolderId = preResolvedFolders?.videoFolderId || (catRow?.videogdriveid as string | null) || null;

  if (isGoogleDriveDirectEnabled()) {
    try {
      if (!movedFolderId) {
        const resolved = await resolveCategoryDualFolderIds(id);
        movedFolderId = resolved.folderId || null;
      }
      if (pathSegments.length === 0) {
        if (movedFolderId) {
          pathSegments = await getDrivePathSegmentsFromRoot(movedFolderId, false);
        } else if (videoFolderId) {
          pathSegments = await getDrivePathSegmentsFromRoot(videoFolderId, true);
        }
      }
      if (movedFolderId) {
        await moveItemToTrashPath(movedFolderId, pathSegments, false);
      }
      if (videoFolderId) {
        await moveItemToTrashPath(videoFolderId, pathSegments, true);
        movedExtraIds.push(videoFolderId);
      }
    } catch (err) {
      console.warn(
        `[upload-service] Failed to move category ${id} folders to CVMS/trash:`,
        err,
      );
    }
  }

  if (catRow) {
    try {
      await ensureTrashArchiveTable();
      await query(
        `INSERT INTO rsp.trash_archive (
           entity_type, original_id, title, original_category_id, original_path_names, drive_folder_id, drive_file_ids, payload
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb);`,
        [
          "category",
          id,
          String(catRow.name || `Category ${id}`),
          origParentId,
          pathSegments,
          movedFolderId,
          movedExtraIds,
          JSON.stringify({
            category: catRow,
            descendants: archiveContext?.descendants || [],
            recordings: archiveContext?.recordings || [],
            materials: archiveContext?.materials || [],
          }),
        ],
      );
    } catch (err) {
      console.warn(`[upload-service] Failed to archive category ${id}:`, err);
    }
  }

  if (!isGoogleDriveDirectEnabled()) {
    try {
      await callUploadService<{ success: boolean }>(`/api/categories/${id}`, {
        method: "DELETE",
      });
    } catch {
      // ignore
    }
  }

  return { success: true };
};

export const deleteRecordingPermanently = async (
  id: number,
): Promise<{ success: boolean }> => {
  // 1. Fetch full recording info and materials
  const recRes = await query(
    "SELECT * FROM rsp.recordings WHERE id = $1 LIMIT 1;",
    [id],
  );
  const rec = recRes.rows[0];

  const matRes = await query(
    "SELECT * FROM rsp.materials WHERE recordingid = $1;",
    [id],
  );

  // Extract original category ID from comment ('orig_parentid:123;...') or parentid
  const commentStr = String(rec?.comment || "");
  const origMatch = commentStr.match(/orig_parentid:(\d+);?/);
  const parsedOrigId = origMatch ? Number(origMatch[1]) : null;
  const origCatId =
    parsedOrigId && parsedOrigId > 1
      ? parsedOrigId
      : rec?.parentid && Number(rec.parentid) > 1
        ? Number(rec.parentid)
        : null;
  let pathSegments = origCatId
    ? await getCategoryNameSegments(origCatId)
    : [];

  let movedRecFolderId: string | null = null;
  let movedVideoDriveId: string | null = null;
  const movedFileIds: string[] = [];

  // 2. Move rec_* folder (or individual files) into trash/<original_path>
  if (isGoogleDriveDirectEnabled() && rec) {
    try {
      const candidateIds = [
        rec.gdriveid ? String(rec.gdriveid) : null,
        rec.audioid ? String(rec.audioid) : null,
        ...matRes.rows.map((m) => (m.gdriveid ? String(m.gdriveid) : null)),
      ].filter((v): v is string => Boolean(v));

      for (const cid of candidateIds) {
        movedRecFolderId = await getRecordingRecFolderId(cid);
        if (movedRecFolderId) break;
      }

      const vidFolderId = rec.videogdriveid
        ? await getRecordingRecFolderId(String(rec.videogdriveid))
        : null;
      movedVideoDriveId =
        vidFolderId || (rec.videogdriveid ? String(rec.videogdriveid) : null);

      // Prefer actual Google Drive folder hierarchy when DB path is missing or truncated
      const audioDriveRef = movedRecFolderId || candidateIds[0] || null;
      if (audioDriveRef) {
        const driveSegs = await getDrivePathSegmentsFromRoot(audioDriveRef, false);
        if (driveSegs.length > 0) {
          pathSegments = driveSegs;
        }
      } else if (movedVideoDriveId) {
        const driveSegs = await getDrivePathSegmentsFromRoot(movedVideoDriveId, true);
        if (driveSegs.length > 0) {
          pathSegments = driveSegs;
        }
      }

      if (movedRecFolderId) {
        await moveItemToTrashPath(movedRecFolderId, pathSegments, false);
      } else {
        const idsToMove = new Set<string>(candidateIds);
        for (const fid of idsToMove) {
          await moveItemToTrashPath(fid, pathSegments, false);
          movedFileIds.push(fid);
        }
      }
      if (movedVideoDriveId) {
        await moveItemToTrashPath(movedVideoDriveId, pathSegments, true);
        movedFileIds.push(movedVideoDriveId);
      }
    } catch (gdriveErr) {
      console.warn(
        `[upload-service] Failed to move recording ${id} files to CVMS/trash:`,
        gdriveErr,
      );
    }
  }

  // 3. Save snapshot into rsp.trash_archive so it can be restored later
  if (rec) {
    try {
      await ensureTrashArchiveTable();
      await query(
        `INSERT INTO rsp.trash_archive (
           entity_type, original_id, title, original_category_id, original_path_names, drive_folder_id, drive_file_ids, payload
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb);`,
        [
          "recording",
          id,
          String(rec.name || `Recording ${id}`),
          origCatId,
          pathSegments,
          movedRecFolderId,
          movedFileIds,
          JSON.stringify({
            recording: rec,
            materials: matRes.rows,
            video_drive_id: movedVideoDriveId,
          }),
        ],
      );
    } catch (archErr) {
      console.warn(
        `[upload-service] Failed to archive recording ${id}:`,
        archErr,
      );
    }
  }

  // 4. Remove from active recordings/materials tables
  await query("DELETE FROM rsp.materials WHERE recordingid = $1;", [id]);
  await query("DELETE FROM rsp.recordings WHERE id = $1;", [id]);

  if (!isGoogleDriveDirectEnabled()) {
    try {
      await callUploadService<{ success: boolean }>(`/api/recordings/${id}`, {
        method: "DELETE",
      });
    } catch {
      // ignore
    }
  }

  return { success: true };
};

export const listTrashArchiveItems = async (): Promise<TrashArchiveRow[]> => {
  await ensureTrashArchiveTable();
  const res = await query(
    "SELECT * FROM rsp.trash_archive ORDER BY archived_at DESC, id DESC LIMIT 200;",
  );
  return res.rows.map((r) => ({
    id: Number(r.id),
    entity_type: r.entity_type as "recording" | "category",
    original_id: Number(r.original_id),
    title: String(r.title || ""),
    original_category_id: r.original_category_id
      ? Number(r.original_category_id)
      : null,
    original_path_names: Array.isArray(r.original_path_names)
      ? r.original_path_names
      : [],
    drive_folder_id: (r.drive_folder_id as string) || null,
    drive_file_ids: Array.isArray(r.drive_file_ids) ? r.drive_file_ids : [],
    payload: (r.payload as Record<string, unknown>) || {},
    archived_at: r.archived_at
      ? new Date(String(r.archived_at)).toISOString()
      : new Date().toISOString(),
  }));
};

export const restoreTrashArchiveItem = async (
  archiveId: number,
): Promise<{ success: boolean }> => {
  await ensureTrashArchiveTable();
  const res = await query(
    "SELECT * FROM rsp.trash_archive WHERE id = $1 LIMIT 1;",
    [archiveId],
  );
  const item = res.rows[0];
  if (!item) {
    throw new Error("Archived item not found.");
  }

  const payload = (item.payload || {}) as Record<string, unknown>;
  const rawOrigCatId = item.original_category_id
    ? Number(item.original_category_id)
    : null;
  const origCatId = rawOrigCatId && rawOrigCatId > 1 ? rawOrigCatId : null;
  const pathNames = Array.isArray(item.original_path_names)
    ? (item.original_path_names as string[]).filter(Boolean)
    : [];

  // Move Drive folder/files back to original active audio & video folders
  if (isGoogleDriveDirectEnabled()) {
    try {
      let audioTargetFolderId: string | null = null;
      let videoTargetFolderId: string | null = null;

      if (origCatId) {
        try {
          const dual = await resolveCategoryDualFolderIds(origCatId);
          audioTargetFolderId = dual.folderId || null;
          videoTargetFolderId = dual.videoFolderId || null;
        } catch {
          // Category may have been deleted; fall back to pathNames below
        }
      }

      if (!audioTargetFolderId) {
        audioTargetFolderId =
          pathNames.length > 0
            ? await resolveActivePathFolderId(pathNames, false)
            : item.entity_type === "category"
              ? await getOrCreateAudioRootFolder()
              : null;
      }

      if (!videoTargetFolderId) {
        videoTargetFolderId =
          pathNames.length > 0
            ? await resolveActivePathFolderId(pathNames, true)
            : item.entity_type === "category"
              ? await getOrCreateVideoRootFolder()
              : null;
      }

      const recPayload = (payload.recording || {}) as Record<string, unknown>;
      const videoDriveId =
        (payload.video_drive_id as string | null) ||
        (recPayload.videogdriveid as string | null) ||
        null;

      if (item.drive_folder_id && audioTargetFolderId) {
        await moveFileToFolder(
          String(item.drive_folder_id),
          audioTargetFolderId,
        );
      }

      if (item.entity_type === "category") {
        // For categories, drive_file_ids contains the videoFolderId
        if (Array.isArray(item.drive_file_ids) && videoTargetFolderId) {
          for (const fid of item.drive_file_ids) {
            if (fid) {
              await moveFileToFolder(String(fid), videoTargetFolderId).catch(
                () => {},
              );
            }
          }
        }
      } else {
        // For recordings, route videoDriveId to videoTargetFolderId and audio/material files to audioTargetFolderId
        if (videoDriveId && videoTargetFolderId) {
          await moveFileToFolder(String(videoDriveId), videoTargetFolderId).catch(
            () => {},
          );
        }
        if (Array.isArray(item.drive_file_ids)) {
          for (const fid of item.drive_file_ids) {
            if (!fid) continue;
            if (videoDriveId && String(fid) === String(videoDriveId)) continue;
            if (audioTargetFolderId) {
              await moveFileToFolder(String(fid), audioTargetFolderId).catch(
                () => {},
              );
            }
          }
        }
      }
    } catch (err) {
      console.warn(
        `[upload-service] Could not move Drive item back for archive ${archiveId}:`,
        err,
      );
    }
  }

  if (item.entity_type === "recording") {
    const rec = (payload.recording || {}) as Record<string, unknown>;
    const mats = Array.isArray(payload.materials)
      ? (payload.materials as Record<string, unknown>[])
      : [];

    const cleanedComment = String(rec.comment || "").replace(
      /orig_parentid:\d+;?/g,
      "",
    );
    let restoreParentId = origCatId || 1;
    if (restoreParentId <= 1 && pathNames.length > 0) {
      const catMatch = await query(
        `SELECT id FROM rsp.categories
         WHERE LOWER(name) = LOWER($1) AND url_path != 'trash' AND url_path NOT LIKE 'trash.%'
         LIMIT 1;`,
        [pathNames[pathNames.length - 1]],
      );
      if (catMatch.rows[0]?.id) {
        restoreParentId = Number(catMatch.rows[0].id);
      }
    }

    await query(
      `INSERT INTO rsp.recordings (
         id, name, path, recdatetime, language, venue, speaker, audioid, videoid, orderind, parentid, gdriveid, videogdriveid, comment, allowed_roles
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (id) DO UPDATE SET parentid = EXCLUDED.parentid, comment = EXCLUDED.comment;`,
      [
        Number(rec.id || item.original_id),
        rec.name || item.title,
        rec.path || "",
        rec.recdatetime || null,
        rec.language || null,
        rec.venue || null,
        rec.speaker || null,
        rec.audioid || null,
        rec.videoid || null,
        Number(rec.orderind || 0),
        restoreParentId,
        rec.gdriveid || null,
        rec.videogdriveid || null,
        cleanedComment || null,
        Array.isArray(rec.allowed_roles) ? rec.allowed_roles : [0],
      ],
    );

    for (const m of mats) {
      await query(
        `INSERT INTO rsp.materials (id, name, recordingid, gdriveid, type, uri, size, allowed_roles)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING;`,
        [
          Number(m.id),
          m.name || "Material",
          Number(rec.id || item.original_id),
          m.gdriveid || null,
          m.type || null,
          m.uri || null,
          m.size || null,
          Array.isArray(m.allowed_roles) ? m.allowed_roles : [0],
        ],
      );
    }
  } else if (item.entity_type === "category") {
    const cats = [
      payload.category as Record<string, unknown>,
      ...((payload.descendants as Record<string, unknown>[]) || []),
    ].filter(Boolean);

    for (const c of cats) {
      const restoredUrl = String(c.url_path || "")
        .replace(/^trash\./, "")
        .trim();
      const rawParent = c.parentid ? Number(c.parentid) : null;
      const restoredParent =
        rawParent && rawParent > 1 ? rawParent : origCatId;
      const restoredPath =
        String(c.path || "") === "1" ? "" : String(c.path || "");
      await query(
        `INSERT INTO rsp.categories (id, name, img, image_url, path, url_path, orderind, parentid, gdriveid, videogdriveid, allowed_roles)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET url_path = EXCLUDED.url_path, parentid = EXCLUDED.parentid, path = EXCLUDED.path;`,
        [
          Number(c.id),
          c.name,
          c.img ?? null,
          c.image_url ?? null,
          restoredPath,
          restoredUrl || `cat-${c.id}`,
          Number(c.orderind || 0),
          restoredParent,
          c.gdriveid ?? null,
          c.videogdriveid ?? null,
          Array.isArray(c.allowed_roles) ? c.allowed_roles : [0],
        ],
      );
    }

    const recs = Array.isArray(payload.recordings)
      ? (payload.recordings as Record<string, unknown>[])
      : [];
    for (const r of recs) {
      await query(
        `INSERT INTO rsp.recordings (id, name, path, recdatetime, language, venue, speaker, audioid, videoid, orderind, parentid, gdriveid, videogdriveid, comment, allowed_roles)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (id) DO NOTHING;`,
        [
          Number(r.id),
          r.name,
          r.path || "",
          r.recdatetime || null,
          r.language || null,
          r.venue || null,
          r.speaker || null,
          r.audioid || null,
          r.videoid || null,
          Number(r.orderind || 0),
          Number(r.parentid || item.original_id),
          r.gdriveid || null,
          r.videogdriveid || null,
          r.comment || null,
          Array.isArray(r.allowed_roles) ? r.allowed_roles : [0],
        ],
      );
    }

    const mats = Array.isArray(payload.materials)
      ? (payload.materials as Record<string, unknown>[])
      : [];
    for (const m of mats) {
      await query(
        `INSERT INTO rsp.materials (id, name, recordingid, gdriveid, type, uri, size, allowed_roles)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING;`,
        [
          Number(m.id),
          m.name || "Material",
          Number(m.recordingid),
          m.gdriveid || null,
          m.type || null,
          m.uri || null,
          m.size || null,
          Array.isArray(m.allowed_roles) ? m.allowed_roles : [0],
        ],
      );
    }
  }

  await query("DELETE FROM rsp.trash_archive WHERE id = $1;", [archiveId]);
  return { success: true };
};

export const moveTrashArchiveItemToDriveTrash = async (
  archiveId: number,
): Promise<{ success: boolean }> => {
  await ensureTrashArchiveTable();
  const res = await query(
    "SELECT drive_folder_id, drive_file_ids FROM rsp.trash_archive WHERE id = $1 LIMIT 1;",
    [archiveId],
  );
  const item = res.rows[0];
  if (!item) {
    throw new Error("Archived item not found.");
  }

  if (isGoogleDriveDirectEnabled()) {
    try {
      if (item.drive_folder_id) {
        await trashDriveItemDirect(String(item.drive_folder_id));
      }
      if (Array.isArray(item.drive_file_ids)) {
        for (const fid of item.drive_file_ids) {
          if (fid) {
            await trashDriveItemDirect(String(fid)).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.warn(
        `[upload-service] Failed moving archive ${archiveId} to Google Drive Trash:`,
        err,
      );
    }
  }

  await query("DELETE FROM rsp.trash_archive WHERE id = $1;", [archiveId]);
  return { success: true };
};

export const clearTrashService = async (): Promise<ClearTrashResponse> => {
  // 1. Fetch and delete all recordings in trash (parentid = 1)
  const trashRecs = await query(
    "SELECT id FROM rsp.recordings WHERE parentid = 1;",
  );
  for (const r of trashRecs.rows) {
    await deleteRecordingPermanently(Number(r.id));
  }

  // 2. Fetch and trash all categories in trash
  const trashCats = await query(
    "SELECT id, gdriveid, videogdriveid FROM rsp.categories WHERE (url_path = 'trash' OR url_path LIKE 'trash.%') AND id != 1;",
  );
  for (const c of trashCats.rows) {
    await deleteCategoryPermanently(Number(c.id), {
      folderId: c.gdriveid as string | null,
      videoFolderId: c.videogdriveid as string | null,
    });
  }

  if (!isGoogleDriveDirectEnabled()) {
    try {
      await callUploadService<ClearTrashResponse>(`/api/trash/clear`, {
        method: "POST",
      });
    } catch {
      // ignore
    }
  }

  return {
    success: true,
    deletedRecordingsCount: trashRecs.rows.length,
    deletedCategoriesCount: trashCats.rows.length,
  };
};
