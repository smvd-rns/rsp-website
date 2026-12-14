import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { CustomPageClient } from "./custom-page-client";

export default async function CustomLmsSitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let page: {
    id: string;
    slug: string;
    title: string;
    blocks: unknown[];
    is_published: boolean;
  } | null = null;

  try {
    const res = await query(
      "SELECT id, slug, title, blocks, is_published FROM lms.site_pages WHERE slug = $1 AND is_published = TRUE LIMIT 1",
      [slug]
    );
    page = res.rows[0] ?? null;
  } catch {
    page = null;
  }

  if (!page) {
    notFound();
  }

  return (
    <CustomPageClient
      page={{
        id: page.id,
        slug: page.slug,
        title: page.title,
        blocks: Array.isArray(page.blocks) ? page.blocks : [],
      }}
    />
  );
}
