import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Loading from "@/components/loading";
import { query } from "@/lib/db";
import type { Faq, FaqCategory } from "@/types";
import { FaqBrowser } from "./_components/faq-browser";

export const metadata: Metadata = {
  title: "FAQ & Spiritual Q&A | Radheshyamdas",
  description:
    "Search and browse questions answered by HG Radheshyam Prabhu across reading rooms, classes, and sadhana.",
};

interface FaqPageProps {
  searchParams: Promise<{ id?: string; q?: string }>;
}

const FaqContent = async ({ searchParams }: FaqPageProps) => {
  await connection();
  const sp = await searchParams;
  const selectedId = sp.id ? Number(sp.id) : null;
  const initialQuery = sp.q ?? "";

  const [catRes, faqRes] = await Promise.all([
    query(
      `SELECT id, name, slug, order_ind
       FROM prod.faq_categories
       ORDER BY order_ind ASC NULLS LAST, id ASC`,
    ),
    query(
      `SELECT id, category_id, question, answer, order_ind, is_published,
              tags, attachments, source_date, source_file, slug, view_count, like_count
       FROM prod.faqs
       WHERE is_published = true
       ORDER BY order_ind ASC NULLS LAST, id DESC`,
    ),
  ]);

  return (
    <FaqBrowser
      categories={catRes.rows as FaqCategory[]}
      initialFaqs={faqRes.rows as Faq[]}
      initialSelectedId={
        selectedId && Number.isFinite(selectedId) ? selectedId : null
      }
      initialQuery={initialQuery}
    />
  );
};

export default function FaqPage({ searchParams }: FaqPageProps) {
  return (
    <Suspense fallback={<Loading />}>
      <FaqContent searchParams={searchParams} />
    </Suspense>
  );
}
