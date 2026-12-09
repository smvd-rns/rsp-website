import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth-server";

interface ShopifyProductSummary {
  id: number;
  title: string;
  handle: string;
  images: Array<{ src: string }>;
  variants: Array<{ id: number; price: string }>;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    const role = Number(session?.role || 0);
    const isAdmin = role === 1 || role === 8;
    if (!session || !isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Admin access required" },
        { status: 403 },
      );
    }

    const res = await fetch(
      "https://voicepublication.in/collections/radheshyam-das-books/products.json?limit=250",
      { cache: "no-store" },
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to fetch from VOICE Publication (${res.status})` },
        { status: 502 },
      );
    }

    const data = (await res.json()) as { products?: ShopifyProductSummary[] };
    const products = (data.products ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      imageUrl: p.images?.[0]?.src ?? "",
      imagesCount: p.images?.length ?? 0,
      variantsCount: p.variants?.length ?? 0,
      price: p.variants?.[0]?.price ?? "0.00",
    }));

    revalidatePath("/books");

    return NextResponse.json({
      success: true,
      syncedAt: new Date().toISOString(),
      count: products.length,
      products,
    });
  } catch (error) {
    console.error("[Admin Books Sync Error]", error);
    return NextResponse.json(
      { error: "Failed to sync books from VOICE Publication" },
      { status: 500 },
    );
  }
}
