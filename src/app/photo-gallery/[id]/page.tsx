import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPhotoAlbumById } from "@/app/actions/photo-gallery-actions";
import { PhotoAlbumDetail } from "./_components/photo-album-detail";

interface PhotoAlbumPageProps {
  params: Promise<{ id: string }>;
}

const PhotoAlbumContent = async ({ params }: PhotoAlbumPageProps) => {
  const { id } = await params;
  const albumId = Number(id);
  const album = await getPhotoAlbumById(albumId);
  if (!album) {
    notFound();
  }

  return <PhotoAlbumDetail album={album} />;
};

export default function PhotoAlbumPage({ params }: PhotoAlbumPageProps) {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading album photos...
        </div>
      }
    >
      <PhotoAlbumContent params={params} />
    </Suspense>
  );
}
