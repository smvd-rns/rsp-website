"use client";

import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_ROLE_ID } from "@/constants";
import { cn } from "@/lib/utils";

export interface BookVariant {
  id: number;
  title: string;
  price: string;
  compareAtPrice: string | null;
  available: boolean;
}

export interface BookProduct {
  id: number;
  title: string;
  handle: string;
  description: string;
  imageUrl: string;
  images: string[];
  price: string;
  minPrice: string;
  hasVariablePrice: boolean;
  compareAtPrice: string | null;
  available: boolean;
  variants: BookVariant[];
  purchaseUrl: string;
}

interface BooksCatalogProps {
  books: BookProduct[];
}

type SortOption = "featured" | "price-asc" | "price-desc";

interface BookCardProps {
  book: BookProduct;
  index: number;
  onSelect: (book: BookProduct) => void;
}

const BookCard = ({ book, index, onSelect }: BookCardProps) => {
  const [imgIndex, setImgIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const images =
    book.images.length > 0 ? book.images : book.imageUrl ? [book.imageUrl] : [];
  const hasMultipleImages = images.length > 1;
  const hasMultipleVariants =
    book.variants.length > 1 && book.variants[0]?.title !== "Default Title";

  useEffect(() => {
    if (!hasMultipleImages || isHovered) return;
    const delayMs = 3000 + (index % 6) * 650;
    const timer = setInterval(() => {
      setImgIndex((i) => (i === images.length - 1 ? 0 : i + 1));
    }, delayMs);
    return () => clearInterval(timer);
  }, [hasMultipleImages, isHovered, index, images.length]);

  const isOnSale =
    book.compareAtPrice && Number(book.compareAtPrice) > Number(book.price);

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImgIndex((i) => (i === 0 ? images.length - 1 : i - 1));
  };

  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImgIndex((i) => (i === images.length - 1 ? 0 : i + 1));
  };

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg"
    >
      <div className="relative aspect-[4/4] w-full overflow-hidden bg-muted/35 p-1.5 sm:p-3">
        {isOnSale && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 z-10 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground shadow-sm sm:left-4 sm:top-4 sm:px-2.5 sm:text-[11px]">
            Sale
          </span>
        )}

        <button
          type="button"
          onClick={() => onSelect(book)}
          className="block h-full w-full overflow-hidden rounded-xl text-left"
        >
          {images.length > 0 ? (
            <div
              className="flex h-full w-full transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${imgIndex * 100}%)` }}
            >
              {images.map((src, idx) => (
                <img
                  key={src}
                  src={src}
                  alt={`${book.title} - photo ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full shrink-0 object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                />
              ))}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-muted text-sm text-muted-foreground">
              No cover image
            </div>
          )}
        </button>

        {hasMultipleImages && (
          <>
            <button
              type="button"
              onClick={prevImage}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-background/85 p-1 text-foreground shadow-sm backdrop-blur-xs transition-opacity sm:left-3.5 sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-background"
            >
              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={nextImage}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-background/85 p-1 text-foreground shadow-sm backdrop-blur-xs transition-opacity sm:right-3.5 sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-background"
            >
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <div className="absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-full bg-background/75 px-1.5 py-0.5 shadow-xs backdrop-blur-xs sm:bottom-4 sm:gap-1.5 sm:px-2 sm:py-1">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setImgIndex(idx);
                  }}
                  aria-label={`View photo ${idx + 1}`}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    idx === imgIndex
                      ? "w-4 bg-primary"
                      : "w-1.5 bg-foreground/35 hover:bg-foreground/65",
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-1 flex-col p-2.5 pt-1.5 sm:p-4 sm:pt-2">
        <button
          type="button"
          onClick={() => onSelect(book)}
          className="text-left"
        >
          <h2 className="line-clamp-2 text-xs font-semibold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-base">
            {book.title}
          </h2>
        </button>

        <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 sm:mt-2 sm:gap-2">
          <span className="text-sm font-bold text-foreground sm:text-base">
            {book.hasVariablePrice
              ? `From Rs. ${book.minPrice}`
              : `Rs. ${book.price}`}
          </span>
          {isOnSale && !book.hasVariablePrice && (
            <span className="text-[11px] text-muted-foreground line-through sm:text-xs">
              Rs. {book.compareAtPrice}
            </span>
          )}
          {hasMultipleVariants && (
            <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary sm:ml-auto sm:px-2 sm:text-[11px]">
              {book.variants.length} options
            </span>
          )}
        </div>

        {book.description && (
          <p className="mt-2 hidden flex-1 text-xs leading-relaxed text-muted-foreground sm:line-clamp-2">
            {book.description}
          </p>
        )}

        <div className="mt-2.5 flex items-center gap-1.5 border-t border-border/60 pt-2 sm:mt-4 sm:gap-2 sm:pt-3">
          {hasMultipleVariants ? (
            <Button
              variant="secondary"
              size="sm"
              className="h-7 w-full px-2 text-[11px] font-medium sm:h-8 sm:px-3 sm:text-xs"
              onClick={() => onSelect(book)}
            >
              <BookOpen className="mr-1 h-3 w-3 sm:mr-1.5 sm:h-3.5 sm:w-3.5" />
              Choose options
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-7 flex-1 px-1.5 text-[11px] sm:h-8 sm:px-3 sm:text-xs"
                onClick={() => onSelect(book)}
              >
                Details
              </Button>
              <Button
                asChild
                size="sm"
                className="h-7 flex-1 px-1.5 text-[11px] sm:h-8 sm:px-3 sm:text-xs"
              >
                <a
                  href={book.purchaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ShoppingBag className="mr-1 h-3 w-3 sm:mr-1.5 sm:h-3.5 sm:w-3.5" />
                  Buy
                </a>
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

export const BooksCatalog = ({ books }: BooksCatalogProps) => {
  const router = useRouter();
  const { session } = useSession();
  const userRole = Number(
    session?.user?.app_metadata?.["role_id"] ??
      session?.user?.user_metadata?.["role"] ??
      0,
  );
  const isAdmin =
    userRole === ADMIN_ROLE_ID ||
    userRole === 1 ||
    userRole === 8 ||
    session?.user?.user_metadata?.["role"] === "admin";

  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [selectedBook, setSelectedBook] = useState<BookProduct | null>(null);
  const [modalImgIndex, setModalImgIndex] = useState(0);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const handleAdminSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/books/sync", { method: "POST" });
      const data = (await res.json()) as {
        success?: boolean;
        count?: number;
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to sync books");
        return;
      }
      toast.success(`Synced ${data.count ?? 0} books from VOICE Publication`);
      router.refresh();
    } catch {
      toast.error("Network error while syncing books");
    } finally {
      setSyncing(false);
    }
  };

  const openBookModal = (book: BookProduct) => {
    setSelectedBook(book);
    setModalImgIndex(0);
    setSelectedVariantIndex(0);
  };

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? books.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.description.toLowerCase().includes(q),
        )
      : [...books];

    if (sortBy === "price-asc") {
      list.sort((a, b) => Number(a.minPrice) - Number(b.minPrice));
    } else if (sortBy === "price-desc") {
      list.sort((a, b) => Number(b.minPrice) - Number(a.minPrice));
    }
    return list;
  }, [books, query, sortBy]);

  const activeVariant =
    selectedBook?.variants[selectedVariantIndex] ?? selectedBook?.variants[0];
  const modalImages = selectedBook
    ? selectedBook.images.length > 0
      ? selectedBook.images
      : selectedBook.imageUrl
        ? [selectedBook.imageUrl]
        : []
    : [];
  const hasMultipleVariants =
    selectedBook &&
    selectedBook.variants.length > 1 &&
    selectedBook.variants[0]?.title !== "Default Title";

  const activePurchaseUrl = selectedBook
    ? activeVariant && hasMultipleVariants
      ? `${selectedBook.purchaseUrl}?variant=${activeVariant.id}`
      : selectedBook.purchaseUrl
    : "";

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      {/* Editorial Hero Header */}
      <section className="border-b border-border/60 bg-gradient-to-b from-primary/8 via-primary/3 to-transparent">
        <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary sm:px-3 sm:py-1 sm:text-xs">
                <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                VOICE Publication • Official Collection
              </div>
              <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground sm:mt-3 sm:text-4xl lg:text-5xl">
                Books by Radheshyam Das
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:mt-2.5 sm:text-base">
                Timeless Bhagavad Gita wisdom, practical mind management, and
                transformational leadership series.
              </p>
            </div>

            {/* Search & Sort Controls */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search books or series..."
                  className="bg-background pl-9"
                  aria-label="Search books"
                />
              </div>
              <div className="flex items-center gap-2.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort books"
                  className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring sm:flex-none"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
                <span className="shrink-0 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
                  {filteredBooks.length}{" "}
                  {filteredBooks.length === 1 ? "book" : "books"}
                </span>
                {isAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAdminSync}
                    disabled={syncing}
                    className="shrink-0"
                  >
                    <RefreshCw
                      className={cn("mr-1.5 h-3.5 w-3.5", syncing && "animate-spin")}
                    />
                    {syncing ? "Syncing..." : "Sync Books"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <div className="mx-auto max-w-7xl px-3 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        {filteredBooks.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center sm:p-14">
            <p className="text-base font-medium text-foreground">
              No books found matching &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try searching for a different title, topic, or series name.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setQuery("")}
            >
              Clear search
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4">
            {filteredBooks.map((book, idx) => (
              <BookCard
                key={book.id}
                book={book}
                index={idx}
                onSelect={openBookModal}
              />
            ))}
          </div>
        )}
      </div>

      {/* Responsive Book Detail Modal (Bottom Sheet on Mobile, Dialog on Desktop) */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-title"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-5 shadow-2xl sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              className="absolute right-4 top-4 z-10 rounded-full bg-muted/80 p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-5 sm:gap-6">
              {/* Image Slider */}
              <div className="sm:col-span-2">
                <div className="relative mx-auto aspect-[3/4] max-w-[260px] overflow-hidden rounded-xl border border-border bg-muted sm:max-w-none">
                  {modalImages.length > 0 && (
                    <div
                      className="flex h-full w-full transition-transform duration-500 ease-out"
                      style={{
                        transform: `translateX(-${modalImgIndex * 100}%)`,
                      }}
                    >
                      {modalImages.map((src, idx) => (
                        <img
                          key={src}
                          src={src}
                          alt={`${selectedBook.title} - photo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full shrink-0 object-contain"
                        />
                      ))}
                    </div>
                  )}
                  {modalImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setModalImgIndex((i) =>
                            i === 0 ? modalImages.length - 1 : i - 1,
                          )
                        }
                        aria-label="Previous photo"
                        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-1.5 text-foreground shadow-sm hover:bg-background"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setModalImgIndex((i) =>
                            i === modalImages.length - 1 ? 0 : i + 1,
                          )
                        }
                        aria-label="Next photo"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-1.5 text-foreground shadow-sm hover:bg-background"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                {modalImages.length > 1 && (
                  <div className="mt-2.5 flex justify-center gap-2 overflow-x-auto pb-1 sm:justify-start">
                    {modalImages.map((src, idx) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setModalImgIndex(idx)}
                        className={cn(
                          "h-14 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                          idx === modalImgIndex
                            ? "border-primary"
                            : "border-transparent opacity-60 hover:opacity-100",
                        )}
                      >
                        <img
                          src={src}
                          alt={`Thumbnail ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details & Variant Options */}
              <div className="flex flex-col sm:col-span-3">
                <h2
                  id="book-modal-title"
                  className="pr-8 font-heading text-xl font-bold text-foreground sm:text-2xl"
                >
                  {selectedBook.title}
                </h2>

                <div className="mt-2.5 flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold text-foreground">
                    Rs. {activeVariant?.price ?? selectedBook.price}
                  </span>
                  {activeVariant?.compareAtPrice &&
                    Number(activeVariant.compareAtPrice) >
                      Number(activeVariant.price) && (
                      <span className="text-sm text-muted-foreground line-through">
                        Rs. {activeVariant.compareAtPrice}
                      </span>
                    )}
                </div>

                {hasMultipleVariants && (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Select Option / Edition
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedBook.variants.map((variant, idx) => (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => setSelectedVariantIndex(idx)}
                          className={cn(
                            "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                            idx === selectedVariantIndex
                              ? "border-primary bg-primary text-primary-foreground shadow-xs"
                              : "border-border bg-background text-foreground hover:bg-muted",
                          )}
                        >
                          {variant.title} — Rs. {variant.price}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="mt-4 flex-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {selectedBook.description ||
                    "Visit VOICE Publication for full book details."}
                </p>

                <div className="mt-6 flex flex-wrap gap-3 border-t border-border pt-4">
                  <Button asChild size="lg" className="w-full sm:flex-1">
                    <a
                      href={activePurchaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ShoppingBag className="mr-2 h-4 w-4" />
                      Purchase on VOICE Publication
                      <ExternalLink className="ml-2 h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
