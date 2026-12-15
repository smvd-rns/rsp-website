"use client";

import { FolderOpen, Pencil } from "lucide-react";
import { useState } from "react";
import { redirect, usePathname } from "next/navigation";
import { CategoryList } from "@/components/category-list";
import { FeaturedSection } from "@/components/featured-section";
import { GuidanceSpotlight } from "@/components/guidance-spotlight";
import { Loading } from "@/components/loading";
import { NotFoundState } from "@/components/not-found-state";
import { RecordingsSection } from "@/components/recordings-section";
import { CategoryEditDialog } from "@/components/admin/category-edit-dialog";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers";
import { ADMIN_ROLE_ID, QUERY_KEY } from "@/constants";
import { useQueryClient } from "@tanstack/react-query";

import {
  type CategoryPageData,
  useCategoryPage,
} from "@/hooks/use-category-page";
import { useHomepage } from "@/hooks/use-homepage";
import { usePublicSync } from "@/hooks/use-public-sync";
import { useRoleSync } from "@/hooks/use-role-sync";
import { clearSyncMetaCache } from "@/lib/sync-worker-client";
import { CategoryBreadcrumbs } from "./category-breadcrumbs";
import { CategoryHero } from "./category-hero";

interface ClientShellProps {
  initialData?: CategoryPageData;
  requestedPath?: string;
}

export const ClientShell = ({
  initialData,
  requestedPath,
}: ClientShellProps) => {
  const pathname = usePathname();
  const slug = pathname.split("/").filter(Boolean);
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [editCategoryOpen, setEditCategoryOpen] = useState(false);

  const userRole = Number(
    session?.user?.app_metadata?.["role_id"] ??
    session?.user?.user_metadata?.["role"] ??
    0
  );
  const isAdmin =
    userRole === ADMIN_ROLE_ID ||
    userRole === 1 ||
    userRole === 8 ||
    session?.user?.user_metadata?.["role"] === "admin";

  const { data: clientData, isPending, error, refetch } = useCategoryPage(
    pathname,
    initialData,
    requestedPath,
  );
  const { data: homepageData } = useHomepage();
  const isSyncing = false;

  // Use database data directly when provided
  const data = (initialData?.category || initialData?.subcategories?.length || initialData?.recordings?.length)
    ? initialData
    : (clientData || initialData);

  const handleRetry = async () => {
    await refetch();
  };

  if (data?.redirectTo) {
    redirect(data.redirectTo);
  }

  if (
    (isPending || isSyncing) &&
    !data?.subcategories?.length &&
    !data?.recordings?.length
  ) {
    return <Loading />;
  }

  if (error) {
    return <NotFoundState onRetry={handleRetry} message={error?.message} />;
  }

  if (slug.length === 0) {
    return (
      <div className="flex flex-col py-4" style={{ gap: "2.5rem" }}>
        <CategoryHero />

        {/* Guidance Spotlight */}
        {homepageData?.spotlights && homepageData.spotlights.length > 0 && (
          <GuidanceSpotlight spotlights={homepageData.spotlights} />
        )}

        {/* Dynamic Featured Sections */}
        {homepageData?.featuredSections?.map((section) => (
          <FeaturedSection key={section.id} section={section} />
        ))}

        {/* Root Categories Section */}
        <section className="flex flex-col gap-6">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" />
            <h2 className="text-2xl font-bold font-heading">
              Explore Categories
            </h2>
          </div>

          <CategoryList
            categories={data?.subcategories.filter(
              (c) => c.url_path !== "trash",
            )}
          />
        </section>

        {/* Featured & Recent Discourses */}
        {data?.recordings && data.recordings.length > 0 && (
          <RecordingsSection
            recordings={data.recordings}
            categoryName="Featured Discourses"
          />
        )}
      </div>
    );
  }

  if (slug.length === 1 && slug[0] === "library") {
    return (
      <div className="flex flex-col gap-8 py-2">
        <CategoryBreadcrumbs />

        <div className="flex flex-col gap-2 border-b border-border pb-6">
          <span className="text-xs font-bold text-primary tracking-wider uppercase">
            Spiritual Library
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold font-heading tracking-tight">
            All Discourses &amp; Categories
          </h1>
          <p className="text-sm text-muted-foreground">
            Explore the complete archive of philosophical lectures, Vedic
            commentaries, and seminar recordings.
          </p>
        </div>

        <section className="flex flex-col gap-4">
          <CategoryList
            categories={data?.subcategories.filter(
              (c) => c.url_path !== "trash",
            )}
          />
        </section>

        {/* Featured & Recent Discourses */}
        {data?.recordings && data.recordings.length > 0 && (
          <RecordingsSection
            recordings={data.recordings}
            categoryName="Featured Discourses"
          />
        )}
      </div>
    );
  }

  if (!data?.category) {
    return <NotFoundState onRetry={handleRetry} />;
  }

  const { category, subcategories, recordings } = data;

  return (
    <div className="flex flex-col gap-6 py-2">
      {/* Category Header Card with Sacred Warm Styling and Saffron Accent */}
      <div className="rounded-2xl bg-linear-to-br from-amber-500/[0.04] via-card to-card border border-amber-500/20 dark:border-amber-500/30 p-4 sm:p-6 shadow-[0_2px_12px_-2px_rgba(0,0,0,0.05)] flex flex-col gap-3 relative overflow-hidden">
        {/* Subtle decorative saffron top accent bar */}
        <div className="absolute top-0 inset-x-0 h-1 bg-linear-to-r from-amber-500 via-orange-500 to-amber-600" />
        <CategoryBreadcrumbs category={category} breadcrumbs={data.breadcrumbs} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold text-primary tracking-wider uppercase">
              Category
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold font-heading tracking-tight">
              {category.name}
            </h1>
          </div>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditCategoryOpen(true)}
              className="gap-2 rounded-xl border-amber-500/35 hover:border-amber-500 hover:bg-amber-500/10 text-amber-900 dark:text-amber-200 self-start sm:self-center cursor-pointer shadow-xs font-semibold"
            >
              <Pencil className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Edit Category</span>
            </Button>
          )}
        </div>
      </div>

      {/* Subcategories Section */}
      {subcategories.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold font-heading flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" />
            Subcategories
          </h2>
          <CategoryList categories={subcategories} />
        </section>
      )}

      {/* Recordings Section */}
      {recordings.length > 0 && (
        <section className="flex flex-col gap-4">
          <RecordingsSection
            {...{ recordings }}
            categoryName={category.name}
            category={category}
          />
        </section>
      )}

      {isAdmin && category && (
        <CategoryEditDialog
          category={category}
          open={editCategoryOpen}
          onOpenChange={setEditCategoryOpen}
          onSuccess={() => {
            refetch();
            queryClient.invalidateQueries({ queryKey: [QUERY_KEY.CATEGORY_PAGE] });
            queryClient.invalidateQueries({ queryKey: [QUERY_KEY.ALL_CATEGORIES] });
          }}
        />
      )}
    </div>
  );
};
