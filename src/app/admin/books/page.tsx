"use client";

import { ArrowLeft, BookOpen, ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface SyncedBookSummary {
  id: number;
  title: string;
  handle: string;
  imageUrl: string;
  imagesCount: number;
  variantsCount: number;
  price: string;
}

export default function AdminBooksPage() {
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [books, setBooks] = useState<SyncedBookSummary[]>([]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/books/sync", { method: "POST" });
      const data = (await res.json()) as {
        success?: boolean;
        syncedAt?: string;
        count?: number;
        products?: SyncedBookSummary[];
        error?: string;
      };

      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to sync books");
        return;
      }

      setBooks(data.products ?? []);
      setLastSyncedAt(data.syncedAt ?? new Date().toISOString());
      toast.success(
        `Synced ${data.count ?? 0} books from VOICE Publication and refreshed /books`,
      );
    } catch {
      toast.error("Network error while syncing books");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Admin Dashboard
          </Link>
          <h1 className="flex items-center gap-2.5 font-heading text-2xl font-bold text-foreground sm:text-3xl">
            <BookOpen className="h-6 w-6 text-primary" />
            Books Sync (VOICE Publication)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The{" "}
            <Link href="/books" className="text-primary underline">
              /books
            </Link>{" "}
            page automatically refreshes weekly (Sundays at 12:00 AM IST). Use
            the button below to immediately rescan{" "}
            <span className="font-medium text-foreground">
              voicepublication.in
            </span>{" "}
            for new books, price updates, descriptions, or photos.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button asChild variant="outline" size="sm">
            <Link href="/books">
              View /books
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button onClick={handleSync} disabled={syncing} size="sm">
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${syncing ? "animate-spin" : ""}`}
            />
            {syncing ? "Syncing..." : "Sync / Rescan Books Now"}
          </Button>
        </div>
      </div>

      {lastSyncedAt && (
        <div className="mb-6 rounded-xl border border-border bg-card p-4 text-sm text-foreground">
          Last synced:{" "}
          <span className="font-semibold">
            {new Date(lastSyncedAt).toLocaleString()}
          </span>{" "}
          — <span className="font-semibold">{books.length}</span> books loaded
          and cache cleared.
        </div>
      )}

      {books.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Book</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Photos</th>
                  <th className="px-4 py-3">Options</th>
                  <th className="px-4 py-3 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">
                      <div className="flex items-center gap-3">
                        {book.imageUrl && (
                          <img
                            src={book.imageUrl}
                            alt={book.title}
                            referrerPolicy="no-referrer"
                            className="h-10 w-8 rounded object-cover"
                          />
                        )}
                        <span className="line-clamp-1">{book.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      Rs. {book.price}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {book.imagesCount}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {book.variantsCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`https://voicepublication.in/products/${book.handle}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        View
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
