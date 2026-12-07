"use client";

import { useCallback, useState } from "react";

export const useBulkSelection = () => {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const toggleItem = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const togglePage = useCallback((pageIds: number[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected =
        pageIds.length > 0 && pageIds.every((id) => next.has(id));
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback((allIds: number[]) => {
    setSelectedIds(new Set(allIds));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const isAllSelected = useCallback(
    (ids: number[]) => ids.length > 0 && ids.every((id) => selectedIds.has(id)),
    [selectedIds],
  );

  const isSomeSelected = useCallback(
    (ids: number[]) =>
      ids.some((id) => selectedIds.has(id)) && !isAllSelected(ids),
    [selectedIds, isAllSelected],
  );

  return {
    selectedIds,
    toggleItem,
    togglePage,
    selectAll,
    clearSelection,
    isAllSelected,
    isSomeSelected,
  };
};
