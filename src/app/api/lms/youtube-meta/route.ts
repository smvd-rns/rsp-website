import { type NextRequest, NextResponse } from "next/server";
import { extractYouTubeId } from "@/lib/lms-types";

export const GET = async (req: NextRequest) => {
  const rawUrl = req.nextUrl.searchParams.get("url") ?? "";
  const videoId = extractYouTubeId(rawUrl);

  if (!videoId) {
    return NextResponse.json({ error: "Invalid YouTube URL" }, { status: 400 });
  }

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const endpoints = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { next: { revalidate: 3600 } });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        error?: string;
      };
      if (data.error || !data.title) continue;
      return NextResponse.json({
        videoId,
        title: String(data.title).trim(),
        author: String(data.author_name ?? "").trim(),
      });
    } catch {
      // try next oEmbed provider
    }
  }

  return NextResponse.json({ error: "Could not fetch video info" }, { status: 404 });
};
