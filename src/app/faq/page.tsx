import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Loading from "@/components/loading";
import { loadPublishedFaqPageData } from "@/lib/faq-search-cache";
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

  const selectedIdNum =
    selectedId && Number.isFinite(selectedId) ? selectedId : null;
  const {
    categories,
    faqs,
    totalCount,
    categoryCounts,
    topTags,
    popularQuestions,
  } = await loadPublishedFaqPageData(selectedIdNum);

  return (
    <FaqBrowser
      categories={categories}
      initialFaqs={faqs}
      initialTotalCount={totalCount}
      initialCategoryCounts={categoryCounts}
      initialTopTags={topTags}
      initialPopularQuestions={popularQuestions}
      initialSelectedId={selectedIdNum}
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
