import { Suspense } from "react";
import { getPhotoAlbums } from "@/app/actions/photo-gallery-actions";
import { PhotoGalleryClient } from "./_components/photo-gallery-client";

interface PhotoGalleryPageProps {
  searchParams: Promise<{
    q?: string;
    from?: string;
    to?: string;
    page?: string;
    size?: string;
  }>;
}

const PhotoGalleryContent = async ({
  searchParams,
}: PhotoGalleryPageProps) => {
  const sp = await searchParams;
  const search = sp.q || "";
  const fromDate = sp.from || "";
  const toDate = sp.to || "";
  const page = Number(sp.page) || 1;
  const pageSize = Number(sp.size) || 10;

  const data = await getPhotoAlbums({
    search,
    fromDate,
    toDate,
    page,
    pageSize,
  });

  return (
    <PhotoGalleryClient
      initialData={data}
      initialSearch={search}
      initialFromDate={fromDate}
      initialToDate={toDate}
    />
  );
};

export default function PhotoGalleryPage({
  searchParams,
}: PhotoGalleryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading photo gallery...
        </div>
      }
    >
      <PhotoGalleryContent searchParams={searchParams} />
    </Suspense>
  );
}
