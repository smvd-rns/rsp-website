import { NextResponse } from "next/server";
import { fetchAndEnsureDictionaries } from "@/lib/dictionary-seed";

export async function GET() {
  try {
    const payload = await fetchAndEnsureDictionaries();

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[/api/dictionaries] Error fetching dictionaries:", error);
    return NextResponse.json(
      { error: (error as Error).message || "Failed to fetch dictionaries" },
      { status: 500 },
    );
  }
}
