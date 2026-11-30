"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_KEY, STORE } from "@/constants";
import { getDB } from "@/lib/idb";
import type { Category } from "@/types";
import { useSession } from "@/components/providers";
import { getAllCategoriesForAdmin } from "@/app/actions/category-actions";

export interface UseCategoriesOptions {
  forceAdmin?: boolean;
}

export const useCategories = (options?: UseCategoriesOptions) => {
  let session = null;
  try {
    session = useSession()?.session;
  } catch {
    // In environments without React context or outside Providers
  }
  const userRole =
    Number(
      (session?.user?.user_metadata as { role?: number })?.role ||
        (session?.user?.app_metadata as { role_id?: number })?.role_id,
    ) || 0;
  const isAdmin =
    userRole === 1 || userRole === 8 || Boolean(options?.forceAdmin);

  return useQuery({
    queryKey: [QUERY_KEY.ALL_CATEGORIES, isAdmin ? "admin" : "public"],
    queryFn: async (): Promise<Category[]> => {
      // 1. If admin (or forced admin), fetch live categories via Server Action or API
      if (isAdmin) {
        try {
          const serverCats = await getAllCategoriesForAdmin();
          if (
            serverCats &&
            Array.isArray(serverCats) &&
            serverCats.length > 0
          ) {
            try {
              const db = await getDB();
              if (db) {
                const tx = db.transaction(STORE.CATEGORIES, "readwrite");
                for (const cat of serverCats) {
                  tx.store.put(cat);
                }
                await tx.done;
              }
            } catch (idbErr) {
              console.warn(
                "[useCategories] Failed to update IDB with admin categories:",
                idbErr,
              );
            }
            return serverCats;
          }
        } catch {
          // Fallback to /api/admin/categories endpoint if action check had issues
          try {
            const res = await fetch("/api/admin/categories");
            if (res.ok) {
              const json = await res.json();
              if (
                json?.categories &&
                Array.isArray(json.categories) &&
                json.categories.length > 0
              ) {
                return json.categories as Category[];
              }
            }
          } catch (err) {
            console.warn(
              "[useCategories] Live admin categories fetch failed, falling back to IDB:",
              err,
            );
          }
        }
      }

      // 2. Fallback to IndexedDB
      try {
        const db = await getDB();
        if (db) {
          const categories = await db.getAll(STORE.CATEGORIES);
          if (categories && categories.length > 0) {
            return categories as Category[];
          }
        }
      } catch (err) {
        console.warn("[useCategories] IDB fetch failed:", err);
      }
      return [];
    },
    staleTime: 60000,
    refetchOnWindowFocus: false,
  });
};
