import { Suspense } from "react";
import { getPhotoAlbums } from "@/app/actions/photo-gallery-actions";
import { verifyAdmin } from "@/lib/auth-utils";
import { PhotoGalleryManager } from "./_components/photo-gallery-manager";

const AdminPhotoGalleryContent = async () => {
  await verifyAdmin(true);
  const { albums } = await getPhotoAlbums({ page: 1, pageSize: 50 });

  return <PhotoGalleryManager initialAlbums={albums} />;
};

export default function AdminPhotoGalleryPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading photo gallery manager...
        </div>
      }
    >
      <AdminPhotoGalleryContent />
    </Suspense>
  );
}
