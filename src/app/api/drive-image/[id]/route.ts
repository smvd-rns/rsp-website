import { type NextRequest, NextResponse } from "next/server";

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
