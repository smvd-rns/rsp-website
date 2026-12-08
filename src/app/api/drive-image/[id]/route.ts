import { type NextRequest, NextResponse } from "next/server";
import { getGoogleDriveAccessToken } from "@/lib/gdrive-service";

const ALLOWED_SIZES = new Set(["200", "400", "500", "600", "800", "1600"]);
const DEFAULT_SIZE = "600";
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

/**
 * Proxies and caches Google Drive images server-side so browsers load them
 * from same-origin without Google 429 rate-limits or third-party blocking.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!id || !DRIVE_ID_REGEX.test(id)) {
    return new NextResponse("Invalid Drive ID", { status: 400 });
  }

  const requestedSize = request.nextUrl.searchParams.get("s");
  const size =
    requestedSize && ALLOWED_SIZES.has(requestedSize)
      ? requestedSize
      : DEFAULT_SIZE;

  const targetUrl = `https://lh3.googleusercontent.com/d/${id}=s${size}`;

  try {
    const response = await fetch(targetUrl, {
      next: { revalidate: 604800 }, // Cache on server for 7 days
    });

    if (response.ok) {
      const contentType = response.headers.get("Content-Type") || "image/webp";
      if (contentType.startsWith("image/")) {
        const imageBuffer = await response.arrayBuffer();
        return new NextResponse(imageBuffer, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control":
              "public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400",
          },
        });
      }
    }
  } catch {
    // Fall through to authenticated Drive API fallback
  }

  // Fallback for private Drive files: fetch via Drive API with OAuth token
  try {
    const token = await getGoogleDriveAccessToken();
    const numericSize = Number.parseInt(size, 10);
    if (numericSize <= 800) {
      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${id}?fields=thumbnailLink&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as { thumbnailLink?: string };
        if (meta.thumbnailLink) {
          const sizedThumb = meta.thumbnailLink.replace(/=s\d+$/, `=s${size}`);
          const thumbRes = await fetch(sizedThumb, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (thumbRes.ok) {
            const contentType =
              thumbRes.headers.get("Content-Type") || "image/jpeg";
            if (contentType.startsWith("image/")) {
              const buf = await thumbRes.arrayBuffer();
              return new NextResponse(buf, {
                headers: {
                  "Content-Type": contentType,
                  "Cache-Control":
                    "public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400",
                },
              });
            }
          }
        }
      }
    }

    const mediaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (mediaRes.ok) {
      const contentType = mediaRes.headers.get("Content-Type") || "image/jpeg";
      if (contentType.startsWith("image/")) {
        const buf = await mediaRes.arrayBuffer();
        return new NextResponse(buf, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control":
              "public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400",
          },
        });
      }
    }
  } catch {
    // Fall through to default artwork redirect
  }

  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: "/rsp.webp",
      "Cache-Control": "no-store",
    },
  });
}
