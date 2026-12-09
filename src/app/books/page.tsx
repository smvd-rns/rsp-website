import type { Metadata } from "next";
import { type BookProduct, BooksCatalog } from "./books-catalog";

export const metadata: Metadata = {
  title: "Books | Radheshyam Das",
  description:
    "Explore books authored by Radheshyam Das on Bhagavad Gita wisdom, mind management, leadership, and spiritual growth.",
};

interface ShopifyProduct {
  id: number;
  title: string;
  handle: string;
  body_html: string | null;
  images: Array<{ src: string }>;
  variants: Array<{
    id: number;
    title: string;
    price: string;
    compare_at_price: string | null;
    available: boolean;
  }>;
}

const stripHtml = (html: string | null): string => {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
};

const fetchRadheshyamDasBooks = async (): Promise<BookProduct[]> => {
  try {
    const res = await fetch(
      "https://voicepublication.in/collections/radheshyam-das-books/products.json?limit=250",
      { next: { revalidate: 604800 } }, // Cache for 7 days (weekly)
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: ShopifyProduct[] };
    return (data.products ?? []).map((p) => {
      const variants = (p.variants ?? []).map((v) => ({
        id: v.id,
        title: v.title,
        price: v.price,
        compareAtPrice: v.compare_at_price,
        available: v.available,
      }));
      const firstVariant = variants[0];
      const prices = variants.map((v) => Number(v.price)).filter((n) => !Number.isNaN(n));
      const minPrice =
        prices.length > 0 ? Math.min(...prices).toFixed(2) : firstVariant?.price ?? "0.00";
      const hasVariablePrice = new Set(prices).size > 1;
      const images = (p.images ?? []).map((img) => img.src);

      return {
        id: p.id,
        title: p.title,
        handle: p.handle,
        description: stripHtml(p.body_html),
        imageUrl: images[0] ?? "",
        images,
        price: firstVariant?.price ?? "0.00",
        minPrice,
        hasVariablePrice,
        compareAtPrice: firstVariant?.compare_at_price ?? null,
        available: variants.some((v) => v.available),
        variants,
        purchaseUrl: `https://voicepublication.in/products/${p.handle}`,
      };
    });
  } catch {
    return [];
  }
};

export default async function BooksPage() {
  const books = await fetchRadheshyamDasBooks();
  return <BooksCatalog books={books} />;
}
