export interface PhotoAlbumImage {
  id: number;
  album_id: number;
  gdrive_file_id: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  order_ind: number;
  created_at: string;
}

export interface PhotoAlbum {
  id: number;
  title: string;
  event_date: string;
  location: string | null;
  description: string | null;
  gdrive_folder_id: string | null;
  created_at: string;
  updated_at: string;
  images: PhotoAlbumImage[];
  image_count: number;
}

export interface PhotoGalleryListResult {
  albums: PhotoAlbum[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
