import { useQuery } from "@tanstack/react-query";
import { QUERY_KEY, STORE } from "@/constants";
import { getDB } from "@/lib/idb";
import type { Category } from "@/types";

export const useCategories = () =>
  useQuery({
    queryKey: [QUERY_KEY.ALL_CATEGORIES],
    queryFn: async (): Promise<Category[]> => {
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
