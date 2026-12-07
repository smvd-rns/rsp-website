import { useQuery } from "@tanstack/react-query";
import { getTrashDataAction } from "@/app/actions/trash-actions";
import { STORE } from "@/constants";
import { getDB } from "@/lib/idb";
import type { Category, Recording } from "@/types";

export const useTrashPage = () =>
  useQuery({
    queryKey: ["trash"],
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      try {
        const liveData = await getTrashDataAction();
        if (liveData?.initialized) {
          return liveData;
        }
      } catch (err) {
        console.error(
          "[useTrashPage] Live query failed, falling back to IDB:",
          err,
        );
      }

      const db = await getDB();
      if (!db) return { categories: [], recordings: [], archiveItems: [], initialized: true };

      const [allCategories, allRecordings] = await Promise.all([
        db.getAll(STORE.CATEGORIES) as Promise<Category[]>,
        db.getAll(STORE.RECORDINGS) as Promise<Recording[]>,
      ]);

      const trashCat = allCategories.find(
        (c) => c.url_path === "trash" || c.id === 1,
      );
      if (!trashCat) {
        return { categories: [], recordings: [], archiveItems: [], initialized: true };
      }

      const trashCategories = allCategories
        .filter(
          (c) =>
            c.path === String(trashCat.id) ||
            (c.url_path && c.url_path.startsWith("trash.")),
        )
        .sort((a, b) => b.id - a.id);

      const trashRecordings = allRecordings
        .filter((r) => r.category_id === trashCat.id)
        .sort((a, b) => b.id - a.id);

      return {
        categories: trashCategories,
        recordings: trashRecordings,
        archiveItems: [],
        initialized: true,
      };
    },
  });
