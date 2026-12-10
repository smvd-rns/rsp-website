"use client";

import {
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { searchFaqsLocally } from "@/lib/faq-local-search";
import { cn } from "@/lib/utils";
import type { Faq, FaqCategory } from "@/types";
import { FaqItemCard } from "./faq-item-card";

interface FaqBrowserProps {
  categories: FaqCategory[];
  initialFaqs: Faq[];
  initialTotalCount?: number;
  initialCategoryCounts?: Record<number, number>;
  initialTopTags?: [string, number][];
  initialPopularQuestions?: Faq[];
  initialSelectedId?: number | null;
  initialQuery?: string;
}

const VOTER_KEY_STORAGE = "rsp_faq_voter_key";
const BOOKMARKS_STORAGE = "rsp_faq_bookmarks";
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

type SortOption = "default" | "most-liked" | "most-viewed" | "newest";

const getOrCreateVoterKey = (): string => {
  if (typeof window === "undefined") return "";
  let key = window.localStorage.getItem(VOTER_KEY_STORAGE);
  if (!key) {
    key =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VOTER_KEY_STORAGE, key);
  }
  return key;
};

export const FaqBrowser = ({
  categories,
  initialFaqs,
  initialTotalCount,
  initialCategoryCounts,
  initialTopTags,
  initialPopularQuestions,
  initialSelectedId = null,
  initialQuery = "",
}: FaqBrowserProps) => {
  const [faqs, setFaqs] = useState<Faq[]>(initialFaqs);
  const [browseTotalCount, setBrowseTotalCount] = useState<number>(
    initialTotalCount ?? initialFaqs.length,
  );
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [expandedId, setExpandedId] = useState<number | null>(
    initialSelectedId,
  );
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [semanticResults, setSemanticResults] = useState<
    (Faq & { score?: number })[] | null
  >(null);
  const [searchMode, setSearchMode] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchStatusMsg, setSearchStatusMsg] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const viewedIdsRef = useRef<Set<number>>(new Set());

  // Hydrate likes & bookmarks from DB (if logged in) or localStorage (if guest)
  useEffect(() => {
    const voterKey = getOrCreateVoterKey();
    let localBookmarks: number[] = [];
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw) as number[];
        if (Array.isArray(parsed)) localBookmarks = parsed;
      }
    } catch {
      // Ignore invalid localStorage
    }

    fetch(`/api/faq/user-state?voterKey=${encodeURIComponent(voterKey)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            isAuthenticated?: boolean;
            likedIds?: number[];
            bookmarkedIds?: number[];
          } | null,
        ) => {
          if (!data) {
            setBookmarkedIds(new Set(localBookmarks));
            return;
          }
          setIsAuthenticated(Boolean(data.isAuthenticated));
          if (Array.isArray(data.likedIds)) {
            setLikedIds(new Set(data.likedIds));
          }
          if (data.isAuthenticated && Array.isArray(data.bookmarkedIds)) {
            setBookmarkedIds(new Set(data.bookmarkedIds));
          } else {
            setBookmarkedIds(new Set(localBookmarks));
          }
        },
      )
      .catch(() => {
        setBookmarkedIds(new Set(localBookmarks));
      });
  }, []);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const allTopicsCount = initialTotalCount ?? initialFaqs.length;

  const categoryCounts = useMemo(() => {
    if (initialCategoryCounts) {
      return new Map<number, number>(
        Object.entries(initialCategoryCounts).map(([k, v]) => [Number(k), v]),
      );
    }
    const counts = new Map<number, number>();
    for (const faq of initialFaqs) {
      const catIds = faq.category_ids?.length
        ? faq.category_ids
        : [faq.category_id];
      for (const id of new Set(catIds)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [initialCategoryCounts, initialFaqs]);

  const topTags = useMemo(() => {
    if (initialTopTags && !selectedCategoryId) {
      return initialTopTags;
    }
    const counts = new Map<string, number>();
    for (const faq of faqs) {
      if (
        selectedCategoryId &&
        faq.category_id !== selectedCategoryId &&
        !faq.category_ids?.includes(selectedCategoryId)
      ) {
        continue;
      }
      for (const tag of faq.tags ?? []) {
        const clean = tag.trim().toLowerCase();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
  }, [initialTopTags, faqs, selectedCategoryId]);

  const faqsRef = useRef(faqs);
  faqsRef.current = faqs;

  const executeSearch = useCallback(
    async (
      queryText: string,
      catId: number | null,
      tagValue: string | null,
      fromDate?: string,
      toDate?: string,
    ) => {
      const trimmed = queryText.trim();
      if (!trimmed) {
        setSemanticResults(null);
        setSearchMode(null);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      setSearchProgress(10);
      setSearchStatusMsg("Starting search...");
      try {
        const params = new URLSearchParams({
          q: trimmed,
          limit: "50",
          stream: "1",
        });
        if (catId) {
          params.set("category_id", String(catId));
        }
        if (tagValue) {
          params.set("tag", tagValue);
        }
        if (fromDate) {
          params.set("dateFrom", fromDate);
        }
        if (toDate) {
          params.set("dateTo", toDate);
        }
        const res = await fetch(`/api/faq/search?${params.toString()}`);
        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              if (!line.trim()) continue;
              const evt = JSON.parse(line) as {
                progress?: number;
                message?: string;
                done?: boolean;
                results?: (Faq & { score?: number })[];
                mode?: string;
              };
              if (typeof evt.progress === "number") {
                setSearchProgress(evt.progress);
              }
              if (evt.message) {
                setSearchStatusMsg(evt.message);
              }
              if (evt.done && evt.results) {
                setSemanticResults(evt.results);
                setSearchMode(evt.mode ?? "hybrid");
              }
            }
          }
        } else {
          const localResults = searchFaqsLocally(faqsRef.current, trimmed, {
            categoryId: catId,
            tag: tagValue,
            limit: 50,
          });
          setSemanticResults(localResults);
          setSearchMode("lexical");
        }
      } catch {
        const localResults = searchFaqsLocally(faqsRef.current, trimmed, {
          categoryId: catId,
          tag: tagValue,
          limit: 50,
        });
        setSemanticResults(localResults);
        setSearchMode("lexical");
      } finally {
        setIsSearching(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!submittedQuery.trim()) {
      setSemanticResults(null);
      setSearchMode(null);
      return;
    }
    executeSearch(
      submittedQuery,
      selectedCategoryId,
      selectedTag,
      dateFrom,
      dateTo,
    );
  }, [
    submittedQuery,
    selectedCategoryId,
    selectedTag,
    dateFrom,
    dateTo,
    executeSearch,
  ]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      handleClearSearch();
      return;
    }
    setPage(1);
    if (trimmed === submittedQuery) {
      executeSearch(trimmed, selectedCategoryId, selectedTag);
    } else {
      setSubmittedQuery(trimmed);
    }
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setSubmittedQuery("");
    setSemanticResults(null);
    setSearchMode(null);
    setPage(1);
  };

  const displayedFaqs = useMemo(() => {
    const base =
      semanticResults && submittedQuery.trim()
        ? semanticResults
        : faqs.filter((faq) => {
            if (
              selectedCategoryId &&
              faq.category_id !== selectedCategoryId &&
              !faq.category_ids?.includes(selectedCategoryId)
            ) {
              return false;
            }
            if (
              selectedTag &&
              !(faq.tags ?? []).some((t) => t.toLowerCase() === selectedTag)
            ) {
              return false;
            }
            return true;
          });

    const filtered = savedOnly
      ? base.filter((f) => bookmarkedIds.has(f.id))
      : base;

    if (sortBy === "most-liked") {
      return [...filtered].sort(
        (a, b) => (b.like_count ?? 0) - (a.like_count ?? 0),
      );
    }
    if (sortBy === "most-viewed") {
      return [...filtered].sort(
        (a, b) => (b.view_count ?? 0) - (a.view_count ?? 0),
      );
    }
    if (sortBy === "newest") {
      return [...filtered].sort((a, b) => {
        const da = a.source_date ? Date.parse(a.source_date) : 0;
        const db = b.source_date ? Date.parse(b.source_date) : 0;
        return db - da;
      });
    }
    return filtered;
  }, [
    faqs,
    semanticResults,
    submittedQuery,
    selectedCategoryId,
    selectedTag,
    savedOnly,
    bookmarkedIds,
    sortBy,
  ]);

  // Fetch paginated FAQs from server whenever browse filters/page/pageSize change
  useEffect(() => {
    if (submittedQuery.trim()) return;

    const isDefaultInitialState =
      page === 1 &&
      pageSize === 20 &&
      selectedCategoryId === null &&
      selectedTag === null &&
      !dateFrom &&
      !dateTo &&
      !savedOnly &&
      sortBy === "default";

    if (isDefaultInitialState) {
      setFaqs(initialFaqs);
      setBrowseTotalCount(initialTotalCount ?? initialFaqs.length);
      return;
    }

    if (savedOnly && bookmarkedIds.size === 0) {
      setFaqs([]);
      setBrowseTotalCount(0);
      return;
    }

    const controller = new AbortController();
    setIsLoadingList(true);

    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      sort: sortBy,
    });
    if (selectedCategoryId) {
      params.set("category_id", String(selectedCategoryId));
    }
    if (selectedTag) {
      params.set("tag", selectedTag);
    }
    if (dateFrom) {
      params.set("dateFrom", dateFrom);
    }
    if (dateTo) {
      params.set("dateTo", dateTo);
    }
    if (savedOnly) {
      params.set("ids", [...bookmarkedIds].join(","));
    }

    fetch(`/api/faq/list?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { faqs?: Faq[]; totalCount?: number } | null) => {
        if (!data) return;
        setFaqs(data.faqs ?? []);
        setBrowseTotalCount(data.totalCount ?? 0);
      })
      .catch(() => {
        // Ignore abort errors
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingList(false);
        }
      });

    return () => controller.abort();
  }, [
    submittedQuery,
    page,
    pageSize,
    selectedCategoryId,
    selectedTag,
    dateFrom,
    dateTo,
    savedOnly,
    sortBy,
    bookmarkedIds,
    initialFaqs,
    initialTotalCount,
  ]);

  const totalCount =
    semanticResults && submittedQuery.trim()
      ? displayedFaqs.length
      : browseTotalCount;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedFaqs = useMemo(() => {
    if (semanticResults && submittedQuery.trim()) {
      return displayedFaqs.slice(startIdx, startIdx + pageSize);
    }
    return faqs;
  }, [
    semanticResults,
    submittedQuery,
    displayedFaqs,
    startIdx,
    pageSize,
    faqs,
  ]);

  const recordView = useCallback(async (faqId: number) => {
    if (viewedIdsRef.current.has(faqId)) return;
    viewedIdsRef.current.add(faqId);
    try {
      const res = await fetch(`/api/faq/${faqId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "view" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { view_count: number };
        setFaqs((prev) =>
          prev.map((f) =>
            f.id === faqId ? { ...f, view_count: data.view_count } : f,
          ),
        );
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (initialSelectedId) {
      recordView(initialSelectedId);
    }
  }, [initialSelectedId, recordView]);

  const handleToggleExpand = (faqId: number) => {
    const next = expandedId === faqId ? null : faqId;
    setExpandedId(next);
    if (next) {
      recordView(next);
    }
  };

  const handleToggleLike = async (faqId: number) => {
    const voterKey = getOrCreateVoterKey();
    try {
      const res = await fetch(`/api/faq/${faqId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "like", voterKey }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          liked: boolean;
          like_count: number;
        };
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (data.liked) next.add(faqId);
          else next.delete(faqId);
          return next;
        });
        setFaqs((prev) =>
          prev.map((f) =>
            f.id === faqId ? { ...f, like_count: data.like_count } : f,
          ),
        );
        setSemanticResults((prev) =>
          prev
            ? prev.map((f) =>
                f.id === faqId ? { ...f, like_count: data.like_count } : f,
              )
            : null,
        );
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleToggleBookmark = async (faqId: number) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(faqId)) next.delete(faqId);
      else next.add(faqId);
      if (!isAuthenticated) {
        try {
          window.localStorage.setItem(
            BOOKMARKS_STORAGE,
            JSON.stringify([...next]),
          );
        } catch {
          // Ignore quota errors
        }
      }
      return next;
    });

    if (isAuthenticated) {
      try {
        const res = await fetch(`/api/faq/${faqId}/engage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bookmark" }),
        });
        if (res.ok) {
          const data = (await res.json()) as { bookmarked?: boolean };
          if (typeof data.bookmarked === "boolean") {
            setBookmarkedIds((prev) => {
              const next = new Set(prev);
              if (data.bookmarked) next.add(faqId);
              else next.delete(faqId);
              return next;
            });
          }
        }
      } catch {
        // Non-blocking
      }
    }
  };

  const popularQuestions = useMemo(() => {
    if (initialPopularQuestions && initialPopularQuestions.length > 0) {
      return initialPopularQuestions;
    }
    return [...faqs]
      .sort(
        (a, b) =>
          (b.view_count ?? 0) +
          (b.like_count ?? 0) * 2 -
          ((a.view_count ?? 0) + (a.like_count ?? 0) * 2),
      )
      .slice(0, 4);
  }, [initialPopularQuestions, faqs]);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className="max-w-7xl w-full overflow-x-hidden mx-auto px-3 sm:px-4 py-4 sm:py-8 pb-24 lg:pb-10 space-y-4 sm:space-y-6 min-h-screen"
      style={{ scrollbarGutter: "stable" }}
    >
      {/* Compact Header + Manual Search Form */}
      <div className="w-full min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-card border border-primary/20 p-3.5 sm:p-6 space-y-3 sm:space-y-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-heading truncate">
                Questions &amp; Answers
              </h1>
              <p className="hidden sm:block text-xs sm:text-sm text-muted-foreground">
                Type your question in your own words and click Search to find
                answers by HG Radheshyam Prabhu.
              </p>
            </div>
          </div>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-1.5 shrink-0 h-8 sm:h-9 px-2.5 sm:px-3 text-xs"
          >
            <Link href="/contact-us">
              <MessageSquarePlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Ask Query</span>
            </Link>
          </Button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex gap-2 w-full min-w-0"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Ask in your own words..."
              className="pl-9 pr-8 h-9 sm:h-11 text-sm bg-background"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            disabled={isSearching}
            className="h-9 sm:h-11 px-3.5 sm:px-5 gap-1.5 shrink-0 text-xs sm:text-sm"
          >
            {isSearching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>Search</span>
          </Button>
        </form>

        {isSearching ? (
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground/85">
                <Sparkles className="w-3.5 h-3.5 text-primary animate-pulse" />
                {searchStatusMsg || "Searching..."}
              </span>
              <span className="font-semibold text-primary">
                {searchProgress}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300 ease-out rounded-full"
                style={{ width: `${searchProgress}%` }}
              />
            </div>
          </div>
        ) : submittedQuery.trim() ? (
          <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
            <Badge
              variant="outline"
              className={`gap-1 text-[11px] font-semibold px-2 py-0.5 ${
                searchMode?.startsWith("hybrid")
                  ? "bg-primary/10 text-primary border-primary/25"
                  : "bg-muted text-muted-foreground border-border"
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {searchMode?.startsWith("hybrid")
                  ? "AI Search"
                  : "Local Search"}
              </span>
            </Badge>
            <span>
              for &ldquo;{submittedQuery}&rdquo; • {totalCount} matching
              question{totalCount === 1 ? "" : "s"}
            </span>
          </div>
        ) : (
          popularQuestions.length > 0 && (
            <div className="flex items-center gap-1.5 w-full max-w-full overflow-x-auto pb-0.5 no-scrollbar">
              <span className="text-[11px] sm:text-xs font-medium text-muted-foreground shrink-0 mr-0.5">
                Popular:
              </span>
              {popularQuestions.map((pq) => (
                <button
                  key={pq.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(null);
                    setSelectedTag(null);
                    setSavedOnly(false);
                    setFaqs((prev) =>
                      prev.some((f) => f.id === pq.id) ? prev : [pq, ...prev],
                    );
                    setExpandedId(pq.id);
                    recordView(pq.id);
                  }}
                  className="text-[11px] sm:text-xs px-2.5 py-1 rounded-full bg-background/85 hover:bg-primary/15 border border-border/70 text-foreground/85 hover:text-primary transition-colors truncate max-w-[200px] sm:max-w-[240px] shrink-0 cursor-pointer"
                  title={pq.question}
                >
                  {pq.question}
                </button>
              ))}
            </div>
          )
        )}
      </div>

      {/* Mobile Compact Filter Dropdowns (visible < lg) */}
      <div className="lg:hidden grid grid-cols-2 gap-2">
        <select
          aria-label="Filter by category"
          value={
            savedOnly
              ? "saved"
              : selectedCategoryId === null
                ? "all"
                : String(selectedCategoryId)
          }
          onChange={(e) => {
            const val = e.target.value;
            setPage(1);
            if (val === "saved") {
              setSavedOnly(true);
              setSelectedCategoryId(null);
            } else if (val === "all") {
              setSavedOnly(false);
              setSelectedCategoryId(null);
            } else {
              setSavedOnly(false);
              setSelectedCategoryId(Number(val));
            }
          }}
          className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Topics ({allTopicsCount})</option>
          <option value="saved">Saved ({bookmarkedIds.size})</option>
          {categories.map((cat) => (
            <option key={cat.id} value={String(cat.id)}>
              {cat.name} ({categoryCounts.get(cat.id) ?? 0})
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by tag"
          value={selectedTag ?? ""}
          onChange={(e) => {
            setPage(1);
            setSelectedTag(e.target.value || null);
          }}
          className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All Tags</option>
          {topTags.map(([tag, count]) => (
            <option key={tag} value={tag}>
              #{tag} ({count})
            </option>
          ))}
        </select>
      </div>

      {/* Main 2-Column Layout: Desktop Left Sidebar + Right Q&A List */}
      <div className="grid gap-6 lg:grid-cols-[270px_1fr] items-start">
        {/* Desktop Left Sidebar: Categories & Tags (hidden on mobile) */}
        <aside className="hidden lg:block space-y-4 sticky top-20">
          <Card className="border-border/80">
            <CardHeader className="pb-3 pt-4 px-4">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-primary" />
                Categories
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 pb-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setSelectedCategoryId(null);
                  setSavedOnly(false);
                }}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
                  selectedCategoryId === null && !savedOnly
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground/80 hover:bg-muted",
                )}
              >
                <span>All Topics</span>
                <span className="text-xs text-muted-foreground">
                  {allTopicsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setSavedOnly((prev) => !prev);
                }}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
                  savedOnly
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground/80 hover:bg-muted",
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5" />
                  Saved
                </span>
                <span className="text-xs text-muted-foreground">
                  {bookmarkedIds.size}
                </span>
              </button>

              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id && !savedOnly;
                const count = categoryCounts.get(cat.id) ?? 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setSavedOnly(false);
                      setSelectedCategoryId((prev) =>
                        prev === cat.id ? null : cat.id,
                      );
                    }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer text-left",
                      active
                        ? "bg-primary/15 text-primary font-semibold"
                        : "text-foreground/80 hover:bg-muted",
                    )}
                  >
                    <span className="truncate pr-2">{cat.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {topTags.length > 0 && (
            <Card className="border-border/80">
              <CardHeader className="pb-3 pt-4 px-4 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Tag className="w-4 h-4 text-primary" />
                  Popular Tags
                </CardTitle>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => {
                      setPage(1);
                      setSelectedTag(null);
                    }}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </CardHeader>
              <CardContent className="px-4 pb-4 flex flex-wrap gap-1.5">
                {topTags.map(([tag, count]) => {
                  const active = selectedTag === tag;
                  return (
                    <Badge
                      key={tag}
                      variant={active ? "default" : "secondary"}
                      className={cn(
                        "cursor-pointer select-none transition-colors text-xs",
                        active && "ring-1 ring-primary",
                      )}
                      onClick={() => {
                        setPage(1);
                        setSelectedTag((prev) => (prev === tag ? null : tag));
                      }}
                    >
                      #{tag} ({count})
                    </Badge>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </aside>

        {/* Right Main Content */}
        <div className="space-y-3 sm:space-y-4 min-w-0 min-h-[560px]">
          {/* Top Controls: Count + Sort + Per Page (native select prevents scroll-lock shake) */}
          {totalCount > 0 && (
            <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2.5 text-[11px] sm:text-sm text-muted-foreground bg-card border border-border/70 rounded-xl px-2.5 sm:px-4 py-2">
              <span className="truncate">
                <span className="hidden sm:inline">Showing </span>
                <strong className="text-foreground">
                  {startIdx + 1}–{Math.min(startIdx + pageSize, totalCount)}
                </strong>
                <span className="hidden sm:inline"> of </span>
                <span className="sm:hidden"> / </span>
                <strong className="text-foreground">{totalCount}</strong>
              </span>

              <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                <label className="inline-flex items-center gap-1.5">
                  <span className="hidden sm:inline">Sort:</span>
                  <select
                    aria-label="Sort questions"
                    value={sortBy}
                    onChange={(e) => {
                      setPage(1);
                      setSortBy(e.target.value as SortOption);
                    }}
                    className="h-7 sm:h-8 rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="default">
                      {submittedQuery.trim() ? "Best Match" : "Recommended"}
                    </option>
                    <option value="newest">Newest</option>
                    <option value="most-liked">Most Liked</option>
                    <option value="most-viewed">Most Viewed</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  <span className="hidden sm:inline">Per page:</span>
                  <select
                    aria-label="Questions per page"
                    value={String(pageSize)}
                    onChange={(e) => {
                      setPage(1);
                      setPageSize(Number(e.target.value));
                    }}
                    className="h-7 sm:h-8 rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={String(size)}>
                        {size} / page
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Date Range Filter (compact single-row on mobile) */}
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-muted-foreground bg-card border border-border/70 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2">
            <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="hidden sm:inline font-medium text-foreground">
              Date Range:
            </span>
            <span className="hidden sm:inline">From</span>
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="h-7 flex-1 min-w-0 sm:flex-initial rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="shrink-0">to</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              className="h-7 flex-1 min-w-0 sm:flex-initial rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                aria-label="Clear dates"
                onClick={() => {
                  setPage(1);
                  setDateFrom("");
                  setDateTo("");
                }}
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-primary hover:underline cursor-pointer shrink-0 sm:ml-auto px-1"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear dates</span>
              </button>
            )}
          </div>

          {/* Results List */}
          {isLoadingList ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Loading questions...</span>
            </div>
          ) : totalCount === 0 ? (
            <div className="text-center py-12 rounded-2xl border border-dashed border-border bg-card/50 space-y-2">
              <p className="text-base font-medium text-foreground">
                {savedOnly
                  ? "No saved questions yet"
                  : "No matching questions found"}
              </p>
              <p className="text-sm text-muted-foreground">
                {savedOnly
                  ? "Click Save on any answer to bookmark it for later."
                  : "Try rephrasing your question or clearing the active filters."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedFaqs.map((faq) => (
                <FaqItemCard
                  key={faq.id}
                  faq={faq}
                  categoryName={categoryMap.get(faq.category_id)}
                  categoryNames={(faq.category_ids?.length
                    ? faq.category_ids
                    : [faq.category_id]
                  )
                    .map((id) => categoryMap.get(id))
                    .filter((n): n is string => Boolean(n))}
                  isExpanded={expandedId === faq.id}
                  isLiked={likedIds.has(faq.id)}
                  isBookmarked={bookmarkedIds.has(faq.id)}
                  onToggleExpand={() => handleToggleExpand(faq.id)}
                  onToggleLike={() => handleToggleLike(faq.id)}
                  onToggleBookmark={() => handleToggleBookmark(faq.id)}
                  onTagClick={(tag) => {
                    setPage(1);
                    setSelectedTag((prev) =>
                      prev === tag.toLowerCase() ? null : tag.toLowerCase(),
                    );
                  }}
                />
              ))}
            </div>
          )}

          {/* Bottom Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
              <span className="text-xs sm:text-sm text-muted-foreground">
                Page <strong className="text-foreground">{safePage}</strong> of{" "}
                <strong className="text-foreground">{totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => handlePageChange(safePage - 1)}
                  className="gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => handlePageChange(safePage + 1)}
                  className="gap-1"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Date Range Filter (compact single-row on mobile) */}
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-muted-foreground bg-card border border-border/70 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2">
            <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="hidden sm:inline font-medium text-foreground">
              Date Range:
            </span>
            <span className="hidden sm:inline">From</span>
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="h-7 flex-1 min-w-0 sm:flex-initial rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="shrink-0">to</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              className="h-7 flex-1 min-w-0 sm:flex-initial rounded-md border border-border bg-background px-1.5 sm:px-2 text-[11px] sm:text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                aria-label="Clear dates"
                onClick={() => {
                  setPage(1);
                  setDateFrom("");
                  setDateTo("");
                }}
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-primary hover:underline cursor-pointer shrink-0 sm:ml-auto px-1"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear dates</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
