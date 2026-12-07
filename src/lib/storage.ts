import { ASSET_BASE_URL } from "@/constants";
import type { Category } from "@/types";
import categoryImageMapRaw from "@/lib/category-image-map.json";

const categoryImageMap = categoryImageMapRaw as Record<string, string>;

export const DEFAULT_FALLBACK_IMAGE_ID = "1uSfBfVRfVqNdhDJteMuOSYbVdYWEAUUZ";
export const DEFAULT_FALLBACK_IMAGE_URL = `https://lh3.googleusercontent.com/d/${DEFAULT_FALLBACK_IMAGE_ID}=s1600`;

export const extractDriveId = (val: string): string | null => {
  const fileMatch = val.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];
  const lh3Match = val.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match?.[1]) return lh3Match[1];
  const idParam = val.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam?.[1]) return idParam[1];
  return null;
};

export const resolveDirectCategoryImageUrl = (
  cat: Category | undefined,
): string | null => {
  if (!cat) return null;

  // 1. If category has an explicit image_url
  if (cat.image_url) {
    const u = String(cat.image_url).trim();
    if (u.startsWith("http")) {
      const driveId = extractDriveId(u);
      if (driveId) {
        return `https://lh3.googleusercontent.com/d/${driveId}=s1600`;
      }
      return u;
    }
    // If it's a relative path like /category-images/77.webp
    if (u.startsWith("/category-images/")) {
      const fname = u.replace("/category-images/", "").replace(/\.[^.]+$/, "");
      const driveId = categoryImageMap[fname];
      if (driveId) {
        return `https://lh3.googleusercontent.com/d/${driveId}=s1600`;
      }
    }
    // If it's a Google Drive file ID directly (alphanumeric string >= 25 chars)
    if (u.length >= 25 && /^[a-zA-Z0-9_-]+$/.test(u)) {
      return `https://lh3.googleusercontent.com/d/${u}=s1600`;
    }
    // Check map for filename or slug
    const normalizedKey = u.replace(/-password-/g, "-pwd-");
    const mapped = categoryImageMap[u] || categoryImageMap[normalizedKey];
    if (mapped) {
      return `https://lh3.googleusercontent.com/d/${mapped}=s1600`;
    }
  }

  // 2. If category has legacy img field or img_id (e.g. 259)
  const imgVal = cat.img ?? (cat as Record<string, unknown>).img_id;
  if (imgVal !== undefined && imgVal !== null && imgVal !== "") {
    const str = String(imgVal).trim();
    // If already a Google Drive file ID directly
    if (str.length >= 25 && /^[a-zA-Z0-9_-]+$/.test(str)) {
      return `https://lh3.googleusercontent.com/d/${str}=s1600`;
    }

    // Direct match in Google Drive map
    if (categoryImageMap[str]) {
      return `https://lh3.googleusercontent.com/d/${categoryImageMap[str]}=s1600`;
    }

    // Convert numeric ID to base-36 (e.g. 259 -> 77, 1 -> 1, 10 -> a)
    const num = Number(imgVal);
    if (!Number.isNaN(num) && num > 0) {
      const base36 = num.toString(36);
      if (categoryImageMap[base36]) {
        return `https://lh3.googleusercontent.com/d/${categoryImageMap[base36]}=s1600`;
      }
    }
  }

  return null;
};

export const isDefaultCategoryArtwork = (url?: string | null): boolean =>
  !url ||
  url === "/rsp.webp" ||
  url === DEFAULT_FALLBACK_IMAGE_URL ||
  url.includes(DEFAULT_FALLBACK_IMAGE_ID);

export const getCategoryImageUrl = (
  cat: Category | undefined,
  _format?: "avif" | "webp",
  allCategories?: Category[] | Map<number, Category> | Record<number, Category>,
): string => {
  if (!cat) return DEFAULT_FALLBACK_IMAGE_URL;

  const direct = resolveDirectCategoryImageUrl(cat);
  if (!isDefaultCategoryArtwork(direct)) {
    return direct as string;
  }

  // Fallback to parent category artwork if allCategories lookup is provided
  if (allCategories) {
    let catMap: Map<number, Category>;
    if (allCategories instanceof Map) {
      catMap = allCategories;
    } else if (Array.isArray(allCategories)) {
      catMap = new Map(allCategories.map((c) => [Number(c.id), c]));
    } else {
      catMap = new Map(
        Object.entries(allCategories).map(([k, v]) => [Number(k), v as Category]),
      );
    }

    // 1. Traverse ancestors using cat.path (e.g. "1016.318" -> [318, 1016])
    const pathStr = String(cat.path || "").trim();
    if (pathStr) {
      const ancestorIds = pathStr
        .split(".")
        .map(Number)
        .filter((n) => !Number.isNaN(n) && n > 0)
        .reverse(); // nearest parent first

      for (const ancId of ancestorIds) {
        const ancestor = catMap.get(ancId);
        if (ancestor) {
          const ancImg = resolveDirectCategoryImageUrl(ancestor);
          if (!isDefaultCategoryArtwork(ancImg)) {
            return ancImg as string;
          }
        }
      }
    }

    // 2. Fallback to parentid / parent_id if path didn't yield an image
    const visited = new Set<number>([Number(cat.id)]);
    let current: Category | undefined = cat;
    while (current) {
      const rawPid =
        (current as Record<string, unknown>).parentid ??
        (current as Record<string, unknown>).parent_id ??
        (current.path && String(current.path).includes(".")
          ? Number(String(current.path).split(".").pop())
          : Number(current.path) || null);
      const pid = Number(rawPid);
      if (!pid || Number.isNaN(pid) || visited.has(pid)) break;
      visited.add(pid);

      current = catMap.get(pid);
      if (current) {
        const pImg = resolveDirectCategoryImageUrl(current);
        if (!isDefaultCategoryArtwork(pImg)) {
          return pImg as string;
        }
      }
    }
  }

  return DEFAULT_FALLBACK_IMAGE_URL;
};

export const getAssetUrl = (id: string): string =>
  id.startsWith("http") ? id : `${ASSET_BASE_URL}${id}`;

export const getAssetProxyUrl = (id: string) => `/api/audio/${id}`;

/**
 * Converts a Google Drive / lh3.googleusercontent.com image URL into a
 * same-origin cached proxy URL (/api/drive-image/[id]?s=...).
 */
export const toDriveImageProxyUrl = (url: string, size = 600): string => {
  if (!url) return url;
  if (
    url.includes("googleusercontent.com") ||
    url.includes("drive.google.com") ||
    url.includes("drive.usercontent.google.com")
  ) {
    const driveId = extractDriveId(url);
    if (driveId) {
      return `/api/drive-image/${driveId}?s=${size}`;
    }
  }
  return url;
};
