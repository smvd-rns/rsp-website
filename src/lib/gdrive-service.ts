import { query } from "./db";
import { formatDateToRecordingPrefix } from "./utils";

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

let cachedToken: TokenCache | null = null;
let cachedCvmsFolderId: string | null = null;
let cachedAudioRootFolderId: string | null = null;
let cachedVideoRootFolderId: string | null = null;
let cachedImagesFolderId: string | null = null;
let cachedPhotoGalleryRootFolderId: string | null = null;
let cachedQueryAttachmentsFolderId: string | null = null;
let cachedTrashRootFolderId: string | null = null;
let cachedAudioTrashRootFolderId: string | null = null;
let cachedVideoTrashRootFolderId: string | null = null;

/**
 * Obtain a fresh Google Drive access token using refresh token.
 */
export const getGoogleDriveAccessToken = async (): Promise<string> => {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.CLIENT_ID;
  const clientSecret =
    process.env.GOOGLE_CLIENT_SECRET || process.env.CLIENT_SECRET;
  const refreshToken =
    process.env.GOOGLE_REFRESH_TOKEN || process.env.REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google Drive credentials in environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).",
    );
  }

  // Reuse cached token if valid for at least another 60 seconds
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.accessToken;
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    console.error(
      "[gdrive-service] Failed to refresh Google access token:",
      errorText,
    );
    throw new Error(`Failed to refresh Google access token: ${errorText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };

  cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };

  return cachedToken.accessToken;
};

/**
 * Helper to make authenticated requests to Google Drive API.
 */
const driveFetch = async <T>(
  path: string,
  options: RequestInit = {},
): Promise<T> => {
  const token = await getGoogleDriveAccessToken();
  const url = path.startsWith("http")
    ? path
    : `https://www.googleapis.com/drive/v3${path}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.body !== undefined
      ? { "Content-Type": "application/json" }
      : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errorText = await res.text();
    console.error(
      `[gdrive-service] API Error ${res.status} on ${url}:`,
      errorText,
    );
    throw new Error(`Google Drive API error (${res.status}): ${errorText}`);
  }

  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return {} as T;
  }

  return (await res.json()) as T;
};

const folderLookupCache = new Map<string, { id: string; name: string }>();

/**
 * Find a folder by name inside a specific parent folder.
 */
export const findFolder = async (
  name: string,
  parentId?: string,
): Promise<{ id: string; name: string } | null> => {
  const cacheKey = `${parentId || "root"}:${name}`;
  if (folderLookupCache.has(cacheKey)) {
    return folderLookupCache.get(cacheKey)!;
  }

  const safeName = name.replace(/'/g, "\\'");
  let query = `name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    query += ` and '${parentId}' in parents`;
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    query,
  )}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await driveFetch<{ files?: { id: string; name: string }[] }>(url);
  if (res.files && res.files.length > 0) {
    folderLookupCache.set(cacheKey, res.files[0]);
    return res.files[0];
  }
  return null;
};

/**
 * Ensure a folder exists inside parentId; if missing, creates it.
 */
export const ensureFolder = async (
  name: string,
  parentId?: string,
): Promise<{ id: string; name: string }> => {
  const cacheKey = `${parentId || "root"}:${name}`;
  if (folderLookupCache.has(cacheKey)) {
    return folderLookupCache.get(cacheKey)!;
  }

  const existing = await findFolder(name, parentId);
  if (existing) {
    folderLookupCache.set(cacheKey, existing);
    return existing;
  }

  const bodyPayload: Record<string, unknown> = {
    name,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentId) {
    bodyPayload.parents = [parentId];
  }

  const created = await driveFetch<{ id: string; name: string }>(
    "/files?supportsAllDrives=true",
    {
      method: "POST",
      body: JSON.stringify(bodyPayload),
    },
  );

  folderLookupCache.set(cacheKey, created);
  return { id: created.id, name };
};

/**
 * Find or create the top-level 'CVMS' container folder in Google Drive.
 * When ROOT_FOLDER_ID (Radheshyam Das) is configured, resolves its parent folder (CVMS)
 * so sibling folders like 'Radheshyam Das Videos' and 'trash' live under CVMS.
 */
export const getOrCreateCvmsFolder = async (): Promise<string> => {
  if (cachedCvmsFolderId) return cachedCvmsFolderId;

  const configuredCvmsId =
    process.env.CVMS_FOLDER_ID || process.env.GOOGLE_DRIVE_CVMS_FOLDER_ID;
  if (configuredCvmsId?.trim()) {
    cachedCvmsFolderId = configuredCvmsId.trim();
    return cachedCvmsFolderId;
  }

  const configuredRootId =
    process.env.ROOT_FOLDER_ID || process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  if (configuredRootId?.trim()) {
    try {
      const meta = await driveFetch<{ parents?: string[] }>(
        `/files/${configuredRootId.trim()}?fields=parents&supportsAllDrives=true`,
      );
      if (meta.parents?.[0]) {
        cachedCvmsFolderId = meta.parents[0];
        return cachedCvmsFolderId;
      }
    } catch {
      // Fall back to looking up 'CVMS' by name
    }
  }

  const folder = await ensureFolder("CVMS");
  cachedCvmsFolderId = folder.id;
  return cachedCvmsFolderId;
};

/**
 * Find or create 'Radheshyam Das' folder inside 'CVMS'.
 * Stores all audio discourses, materials, images, and category hierarchies.
 */
export const getOrCreateAudioRootFolder = async (): Promise<string> => {
  if (cachedAudioRootFolderId) return cachedAudioRootFolderId;
  const configuredRoot = process.env.ROOT_FOLDER_ID?.trim();
  if (configuredRoot) {
    cachedAudioRootFolderId = configuredRoot;
    return cachedAudioRootFolderId;
  }
  const cvmsId = await getOrCreateCvmsFolder();
  const folder = await ensureFolder("Radheshyam Das", cvmsId);
  cachedAudioRootFolderId = folder.id;
  return cachedAudioRootFolderId;
};

/**
 * Find or create 'Radheshyam Das Videos' folder inside 'CVMS'.
 * Mirrors all category and recording folder structures for video assets.
 */
export const getOrCreateVideoRootFolder = async (): Promise<string> => {
  if (cachedVideoRootFolderId) return cachedVideoRootFolderId;
  const configuredVideoRoot = process.env.ROOT_VIDEO_FOLDER_ID?.trim();
  if (configuredVideoRoot) {
    cachedVideoRootFolderId = configuredVideoRoot;
    return cachedVideoRootFolderId;
  }
  const cvmsId = await getOrCreateCvmsFolder();
  const folder = await ensureFolder("Radheshyam Das Videos", cvmsId);
  cachedVideoRootFolderId = folder.id;
  return cachedVideoRootFolderId;
};

/**
 * Ensure a dedicated Images folder exists under 'Radheshyam Das'.
 */
export const getOrCreateImagesFolder = async (): Promise<string> => {
  if (cachedImagesFolderId) return cachedImagesFolderId;
  const configuredImages = process.env.IMAGES_DIRECTORY?.trim();
  if (configuredImages) {
    cachedImagesFolderId = configuredImages;
    return cachedImagesFolderId;
  }
  const audioRootId = await getOrCreateAudioRootFolder();
  const folder = await ensureFolder("Images", audioRootId);
  cachedImagesFolderId = folder.id;
  return cachedImagesFolderId;
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Find or create 'Photo Gallery' folder directly inside 'CVMS'
 * (alongside 'Radheshyam Das', 'Radheshyam Das Videos', and 'trash').
 */
export const getOrCreatePhotoGalleryRootFolder = async (): Promise<string> => {
  if (cachedPhotoGalleryRootFolderId) return cachedPhotoGalleryRootFolderId;
  const cvmsId = await getOrCreateCvmsFolder();
  const folder = await ensureFolder("Photo Gallery", cvmsId);
  cachedPhotoGalleryRootFolderId = folder.id;

  // Ensure anyone-with-link reader permission on Photo Gallery root so Drive image thumbnails load fast
  try {
    await driveFetch(`/files/${folder.id}/permissions?supportsAllDrives=true`, {
      method: "POST",
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    });
  } catch {
    // Ignore if already shared or restricted by org policy; /api/drive-image has auth fallback
  }

  return cachedPhotoGalleryRootFolderId;
};

/**
 * Resolves or creates the Drive folder for a photo album:
 * CVMS / Photo Gallery / <Year> / <Month> / <Date>_<Place>_<Event Title>
 */
export const resolvePhotoAlbumFolderId = async (
  eventDate: string,
  eventTitle: string,
  existingFolderId?: string | null,
  location?: string | null,
): Promise<string> => {
  const parsed = new Date(eventDate);
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const year = String(safeDate.getUTCFullYear());
  const month = MONTH_NAMES[safeDate.getUTCMonth()] || "January";
  const datePart = formatDateToRecordingPrefix(eventDate);
  const cleanPlace = (location || "")
    .trim()
    .replace(/[/\\?%*:|"<>_]/g, " ");
  const cleanTitle =
    eventTitle.trim().replace(/[/\\?%*:|"<>_]/g, " ") || "Untitled Event";
  const folderName = [datePart, cleanPlace, cleanTitle]
    .filter(Boolean)
    .join("_");

  const galleryRootId = await getOrCreatePhotoGalleryRootFolder();
  const yearFolder = await ensureFolder(year, galleryRootId);
  const monthFolder = await ensureFolder(month, yearFolder.id);

  if (existingFolderId && (await isDriveItemActive(existingFolderId))) {
    await moveFileToFolder(existingFolderId, monthFolder.id);
    await renameDriveItem(existingFolderId, folderName);
    return existingFolderId;
  }

  const albumFolder = await ensureFolder(folderName, monthFolder.id);
  return albumFolder.id;
};

/**
 * Ensure a dedicated Query Attachments folder exists under 'Radheshyam Das'.
 */
export const getOrCreateQueryAttachmentsFolder = async (): Promise<string> => {
  if (cachedQueryAttachmentsFolderId) return cachedQueryAttachmentsFolderId;
  const configuredAttachments = process.env.QUERY_ATTACHMENTS_DIR_ID?.trim();
  if (configuredAttachments) {
    cachedQueryAttachmentsFolderId = configuredAttachments;
    return cachedQueryAttachmentsFolderId;
  }
  const audioRootId = await getOrCreateAudioRootFolder();
  const folder = await ensureFolder("Query Attachments", audioRootId);
  cachedQueryAttachmentsFolderId = folder.id;
  return cachedQueryAttachmentsFolderId;
};

/**
 * Checks whether a Google Drive file/folder exists and is not trashed.
 */
const isDriveItemActive = async (fileId: string): Promise<boolean> => {
  try {
    const file = await driveFetch<{ id?: string; trashed?: boolean }>(
      `/files/${fileId}?fields=id,trashed&supportsAllDrives=true`,
    );
    return Boolean(file.id) && !file.trashed;
  } catch {
    return false;
  }
};

/**
 * Resolves an existing recording's Drive folder ID.
 * If itemId is an active folder, returns it directly.
 * If itemId is a file (e.g. legacy recordings where gdriveid stored the audio file ID),
 * returns its active parent folder only if that parent is a 'rec_*' folder; otherwise null.
 */
const resolveExistingRecFolderId = async (
  itemId: string,
): Promise<string | null> => {
  try {
    const file = await driveFetch<{
      id?: string;
      mimeType?: string;
      trashed?: boolean;
      parents?: string[];
    }>(
      `/files/${itemId}?fields=id,mimeType,trashed,parents&supportsAllDrives=true`,
    );
    if (!file.id || file.trashed) {
      return null;
    }
    if (file.mimeType === "application/vnd.google-apps.folder") {
      return file.id;
    }
    const parentId = file.parents?.[0];
    if (!parentId) {
      return null;
    }
    const parent = await driveFetch<{
      id?: string;
      name?: string;
      mimeType?: string;
      trashed?: boolean;
    }>(
      `/files/${parentId}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
    );
    if (
      parent.id &&
      !parent.trashed &&
      parent.mimeType === "application/vnd.google-apps.folder" &&
      parent.name?.startsWith("rec_")
    ) {
      return parent.id;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Recursively resolves the folder hierarchy for a category across BOTH
 * 'Radheshyam Das' (audio/materials) AND 'Radheshyam Das Videos' (videos).
 * Returns { folderId, videoFolderId }.
 */
export const resolveCategoryDualFolderIds = async (
  categoryId: number,
): Promise<{ folderId: string; videoFolderId: string }> => {
  const audioRootId = await getOrCreateAudioRootFolder();
  const videoRootId = await getOrCreateVideoRootFolder();

  try {
    const catRes = await query(
      "SELECT id, name, path, gdriveid, videogdriveid FROM rsp.categories WHERE id = $1 LIMIT 1;",
      [categoryId],
    );
    const category = catRes.rows[0];

    if (!category) {
      throw new Error(
        `[gdrive-service] Category ${categoryId} not found; refusing to fall back to root folders.`,
      );
    }

    // Fast-path: If the category already has active Google Drive folders tracked, reuse them directly
    if (category.gdriveid && category.videogdriveid) {
      const [audioActive, videoActive] = await Promise.all([
        isDriveItemActive(category.gdriveid),
        isDriveItemActive(category.videogdriveid),
      ]);
      if (audioActive && videoActive) {
        return {
          folderId: category.gdriveid,
          videoFolderId: category.videogdriveid,
        };
      }
    }

    const pathStr = (category.path as string) || "";
    const ancestorIds = pathStr
      .split(".")
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => !Number.isNaN(n) && n > 0);

    let ancestorNames: string[] = [];
    if (ancestorIds.length > 0) {
      const ancRes = await query(
        "SELECT id, name FROM rsp.categories WHERE id = ANY($1::bigint[]);",
        [ancestorIds],
      );

      if (ancRes.rows && ancRes.rows.length > 0) {
        const ancestorMap = new Map(
          ancRes.rows.map((a: { id: number | string; name: string }) => [
            Number(a.id),
            a.name,
          ]),
        );
        ancestorNames = ancestorIds
          .map((id) => ancestorMap.get(id))
          .filter((name): name is string => Boolean(name));
      }
    }

    // Sequence of folder names from root down to this category
    const folderNames = [...ancestorNames, category.name];

    // Concurrently build / verify hierarchy in both 'Radheshyam Das' (audio) and 'Radheshyam Das Videos' (video)
    const [currentAudioParent, currentVideoParent] = await Promise.all([
      (async () => {
        let parent = audioRootId;
        for (const name of folderNames) {
          const folder = await ensureFolder(name, parent);
          parent = folder.id;
        }
        return parent;
      })(),
      (async () => {
        let parent = videoRootId;
        for (const name of folderNames) {
          const folder = await ensureFolder(name, parent);
          parent = folder.id;
        }
        return parent;
      })(),
    ]);

    // Save newly resolved folder IDs to rsp.categories for future zero-creation lookups
    if (currentAudioParent && currentVideoParent) {
      await query(
        "UPDATE rsp.categories SET gdriveid = $1, videogdriveid = $2 WHERE id = $3;",
        [currentAudioParent, currentVideoParent, categoryId],
      );
    }

    return {
      folderId: currentAudioParent,
      videoFolderId: currentVideoParent,
    };
  } catch (err) {
    console.error(
      `[gdrive-service] Error resolving dual folders for category ${categoryId}:`,
      err,
    );
    throw err;
  }
};

/**
 * Resolves or creates dedicated dual folders for a recording:
 * - 'rec_<recordingTitle>' inside category folder in 'Radheshyam Das' (audio & study materials)
 * - 'rec_<recordingTitle>' inside category folder in 'Radheshyam Das Videos' (videos mirror)
 */
export const resolveRecordingDualFolderIds = async (
  categoryId: number,
  recordingTitle: string,
  existingFolderId?: string | null,
  existingVideoFolderId?: string | null,
): Promise<{ folderId: string; videoFolderId: string }> => {
  const { folderId: catAudioFolderId, videoFolderId: catVideoFolderId } =
    await resolveCategoryDualFolderIds(categoryId);

  const cleanTitle = recordingTitle.trim().replace(/[/\\?%*:|"<>]/g, " ");
  const recFolderName = `rec_${cleanTitle}`;

  const recAudioFolderId = existingFolderId
    ? await resolveExistingRecFolderId(existingFolderId)
    : null;
  const recVideoFolderId = existingVideoFolderId
    ? await resolveExistingRecFolderId(existingVideoFolderId)
    : null;

  const [resolvedAudio, resolvedVideo] = await Promise.all([
    (async () => {
      if (recAudioFolderId && catAudioFolderId) {
        await moveFileToFolder(recAudioFolderId, catAudioFolderId);
        return recAudioFolderId;
      }
      if (!recAudioFolderId && catAudioFolderId) {
        const folder = await ensureFolder(recFolderName, catAudioFolderId);
        return folder.id;
      }
      return recAudioFolderId || catAudioFolderId;
    })(),
    (async () => {
      if (recVideoFolderId && catVideoFolderId) {
        await moveFileToFolder(recVideoFolderId, catVideoFolderId);
        return recVideoFolderId;
      }
      if (!recVideoFolderId && catVideoFolderId) {
        const videoFolder = await ensureFolder(recFolderName, catVideoFolderId);
        return videoFolder.id;
      }
      return recVideoFolderId || catVideoFolderId;
    })(),
  ]);

  return {
    folderId: resolvedAudio || catAudioFolderId,
    videoFolderId: resolvedVideo || catVideoFolderId,
  };
};

/**
 * Initiates a Google Drive Resumable Upload Session directly.
 */
export const createDriveResumableUploadSession = async (
  fileName: string,
  mimeType: string,
  origin?: string,
  parentFolderId?: string,
): Promise<{ sessionUrl: string; uniqueFileName: string }> => {
  const token = await getGoogleDriveAccessToken();
  const targetParent = parentFolderId || (await getOrCreateAudioRootFolder());

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": mimeType || "application/octet-stream",
  };

  if (origin) {
    headers.Origin = origin;
  }

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: fileName,
        parents: [targetParent],
      }),
    },
  );

  if (!res.ok) {
    const errorText = await res.text();
    console.error(
      "[gdrive-service] Failed to create resumable upload session:",
      errorText,
    );
    throw new Error(
      `Failed to create Google Drive resumable upload session (${res.status}): ${errorText}`,
    );
  }

  const sessionUrl = res.headers.get("Location");
  if (!sessionUrl) {
    throw new Error(
      "Google Drive did not return a resumable session Location header.",
    );
  }

  return { sessionUrl, uniqueFileName: fileName };
};

/**
 * Move or add a file/folder to a parent folder in Google Drive.
 */
export const moveFileToFolder = async (
  fileId: string,
  newParentId: string,
): Promise<void> => {
  if (!fileId || !newParentId || fileId === newParentId) {
    return;
  }

  const file = await driveFetch<{ parents?: string[] }>(
    `/files/${fileId}?fields=parents&supportsAllDrives=true`,
  );

  const parents = file.parents || [];
  if (parents.includes(newParentId)) {
    return;
  }

  const params = new URLSearchParams({
    addParents: newParentId,
    supportsAllDrives: "true",
  });
  if (parents.length > 0) {
    params.set("removeParents", parents.join(","));
  }

  await driveFetch(`/files/${fileId}?${params.toString()}`, {
    method: "PATCH",
    body: JSON.stringify({}),
  });
};

/**
 * Rename a file or folder in Google Drive.
 */
export const renameDriveItem = async (
  itemId: string,
  newName: string,
): Promise<void> => {
  await driveFetch(`/files/${itemId}?supportsAllDrives=true`, {
    method: "PATCH",
    body: JSON.stringify({ name: newName }),
  });
};

const assertNotProtectedRootFolder = async (itemId: string): Promise<void> => {
  const protectedIds = new Set<string>();
  for (const id of [
    cachedCvmsFolderId,
    cachedAudioRootFolderId,
    cachedVideoRootFolderId,
    cachedImagesFolderId,
    cachedPhotoGalleryRootFolderId,
    cachedQueryAttachmentsFolderId,
    cachedTrashRootFolderId,
    cachedAudioTrashRootFolderId,
    cachedVideoTrashRootFolderId,
  ]) {
    if (id) protectedIds.add(id);
  }

  try {
    protectedIds.add(await getOrCreateAudioRootFolder());
    protectedIds.add(await getOrCreateVideoRootFolder());
  } catch {
    // If root lookup fails, still enforce any cached IDs above
  }

  if (protectedIds.has(itemId)) {
    throw new Error(
      `[gdrive-service] Refusing to trash or delete protected root Google Drive folder: ${itemId}`,
    );
  }
};

/**
 * Trash an item in Google Drive.
 */
export const trashDriveItemDirect = async (
  itemId: string,
): Promise<{ success: boolean }> => {
  await assertNotProtectedRootFolder(itemId);
  await driveFetch(`/files/${itemId}?supportsAllDrives=true`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: true }),
  });
  return { success: true };
};

/**
 * Untrash an item in Google Drive.
 */
export const untrashDriveItemDirect = async (
  itemId: string,
): Promise<{ success: boolean }> => {
  await driveFetch(`/files/${itemId}?supportsAllDrives=true`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: false }),
  });
  return { success: true };
};

/**
 * Find or create the 'trash' folder inside 'CVMS' (never hard-deletes).
 */
export const getOrCreateTrashRootFolder = async (): Promise<string> => {
  if (cachedTrashRootFolderId) return cachedTrashRootFolderId;
  const cvmsId = await getOrCreateCvmsFolder();
  const folder = await ensureFolder("trash", cvmsId);
  cachedTrashRootFolderId = folder.id;
  return cachedTrashRootFolderId;
};

/**
 * Find or create 'Radheshyam Das' inside 'CVMS/trash'.
 */
export const getOrCreateAudioTrashRootFolder = async (): Promise<string> => {
  if (cachedAudioTrashRootFolderId) return cachedAudioTrashRootFolderId;
  const trashRootId = await getOrCreateTrashRootFolder();
  const folder = await ensureFolder("Radheshyam Das", trashRootId);
  cachedAudioTrashRootFolderId = folder.id;
  return cachedAudioTrashRootFolderId;
};

/**
 * Find or create 'Radheshyam Das Videos' inside 'CVMS/trash'.
 */
export const getOrCreateVideoTrashRootFolder = async (): Promise<string> => {
  if (cachedVideoTrashRootFolderId) return cachedVideoTrashRootFolderId;
  const trashRootId = await getOrCreateTrashRootFolder();
  const folder = await ensureFolder("Radheshyam Das Videos", trashRootId);
  cachedVideoTrashRootFolderId = folder.id;
  return cachedVideoTrashRootFolderId;
};

/**
 * Resolves the human-readable category path segments for a categoryId
 * (e.g. ['Daily Online Reading', 'Chaitanya Leela (Morning Reading)']).
 */
export const getCategoryNameSegments = async (
  categoryId: number,
): Promise<string[]> => {
  if (!categoryId || categoryId <= 1) return [];
  const catRes = await query(
    "SELECT id, name, path FROM rsp.categories WHERE id = $1 LIMIT 1;",
    [categoryId],
  );
  const category = catRes.rows[0];
  if (!category) return [];

  const ancestorIds = String(category.path || "")
    .split(".")
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => !Number.isNaN(n) && n > 1);

  let ancestorNames: string[] = [];
  if (ancestorIds.length > 0) {
    const ancRes = await query(
      "SELECT id, name FROM rsp.categories WHERE id = ANY($1::bigint[]);",
      [ancestorIds],
    );
    const map = new Map(
      ancRes.rows.map((a: { id: number | string; name: string }) => [
        Number(a.id),
        String(a.name),
      ]),
    );
    ancestorNames = ancestorIds
      .map((id) => map.get(id))
      .filter((name): name is string => Boolean(name));
  }

  return [...ancestorNames, String(category.name)];
};

/**
 * Walks up a Google Drive item's parent chain to either the audio root ('Radheshyam Das')
 * or video root ('Radheshyam Das Videos') and returns the category folder names along the way.
 * Returns [] if the item is already under trash, not under the root, or on API error.
 */
export const getDrivePathSegmentsFromRoot = async (
  itemId: string,
  isVideo = false,
): Promise<string[]> => {
  try {
    const rootId = isVideo
      ? await getOrCreateVideoRootFolder()
      : await getOrCreateAudioRootFolder();
    const trashRootId = await getOrCreateTrashRootFolder().catch(() => null);

    const segments: string[] = [];
    let currentId: string | undefined = itemId;

    for (let depth = 0; depth < 15 && currentId; depth++) {
      const meta = await driveFetch<{
        id?: string;
        name?: string;
        parents?: string[];
      }>(`/files/${currentId}?fields=id,name,parents&supportsAllDrives=true`);

      const parentId = meta.parents?.[0];
      if (!parentId) return [];
      if (parentId === trashRootId) return [];
      if (parentId === rootId) {
        return segments.reverse();
      }

      const parentMeta = await driveFetch<{ id?: string; name?: string }>(
        `/files/${parentId}?fields=id,name&supportsAllDrives=true`,
      );
      if (parentMeta.name) {
        if (parentMeta.name.toLowerCase() === "trash") return [];
        segments.push(parentMeta.name);
      }
      currentId = parentId;
    }

    return [];
  } catch {
    return [];
  }
};

/**
 * Ensures the active category path exists under 'Radheshyam Das' (or 'Radheshyam Das Videos')
 * and returns its folder ID. Used when restoring items whose category row is missing.
 */
export const resolveActivePathFolderId = async (
  categorySegments: string[],
  isVideo = false,
): Promise<string> => {
  let parent = isVideo
    ? await getOrCreateVideoRootFolder()
    : await getOrCreateAudioRootFolder();
  for (const seg of categorySegments) {
    if (!seg) continue;
    const folder = await ensureFolder(seg, parent);
    parent = folder.id;
  }
  return parent;
};

/**
 * Ensures the mirrored path exists inside CVMS/trash/<Radheshyam Das | Radheshyam Das Videos>/<segments...>
 * and returns its folder ID.
 */
export const resolveTrashPathFolderId = async (
  categorySegments: string[],
  isVideo = false,
): Promise<string> => {
  let parent = isVideo
    ? await getOrCreateVideoTrashRootFolder()
    : await getOrCreateAudioTrashRootFolder();
  for (const seg of categorySegments) {
    if (!seg) continue;
    const folder = await ensureFolder(seg, parent);
    parent = folder.id;
  }
  return parent;
};

/**
 * Moves a Google Drive file or folder into trash/<categorySegments...>
 * (under Radheshyam Das or Radheshyam Das Videos) without permanently deleting it.
 */
export const moveItemToTrashPath = async (
  itemId: string,
  categorySegments: string[],
  isVideo = false,
): Promise<{ targetFolderId: string }> => {
  await assertNotProtectedRootFolder(itemId);
  const targetFolderId = await resolveTrashPathFolderId(
    categorySegments,
    isVideo,
  );
  await moveFileToFolder(itemId, targetFolderId);
  return { targetFolderId };
};

/**
 * Returns the 'rec_*' folder ID for a Drive item (either the item itself if it is a 'rec_*' folder,
 * or its parent folder if its parent is a 'rec_*' folder).
 */
export const getRecordingRecFolderId = async (
  fileId: string,
): Promise<string | null> => {
  try {
    const meta = await driveFetch<{
      id?: string;
      name?: string;
      mimeType?: string;
      parents?: string[];
    }>(
      `/files/${fileId}?fields=id,name,mimeType,parents&supportsAllDrives=true`,
    );
    if (
      meta.mimeType === "application/vnd.google-apps.folder" &&
      meta.name?.startsWith("rec_")
    ) {
      return meta.id || fileId;
    }
    const parentId = meta.parents?.[0];
    if (!parentId) return null;
    const parentMeta = await driveFetch<{ id?: string; name?: string }>(
      `/files/${parentId}?fields=id,name&supportsAllDrives=true`,
    );
    if (parentMeta.name?.startsWith("rec_")) {
      return parentMeta.id || null;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Move a file or folder to Google Drive Trash (never hard-delete via DELETE).
 */
export const deleteDriveItemDirect = async (
  itemId: string,
): Promise<{ success: boolean }> => {
  return trashDriveItemDirect(itemId);
};
