import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const [speakersRes, languagesRes, contentTypesRes, venuesRes, eventsRes] =
      await Promise.all([
        query("SELECT id, name FROM prod.speakers ORDER BY name ASC;"),
        query(
          "SELECT id, name, native_name FROM prod.languages ORDER BY name ASC;",
        ),
        query("SELECT id, name FROM prod.content_types ORDER BY name ASC;"),
        query("SELECT id, name FROM prod.venues ORDER BY name ASC;"),
        query(
          "SELECT id, name, short_name FROM prod.events ORDER BY name ASC;",
        ),
      ]);

    const payload = {
      speakers: speakersRes.rows.map((r: { id: string | number; name: string }) => ({
        id: Number(r.id),
        name: String(r.name || ""),
      })),
      languages: languagesRes.rows.map(
        (r: { id: string | number; name: string; native_name?: string | null }) => ({
          id: Number(r.id),
          name: String(r.name || ""),
          native_name: r.native_name ? String(r.native_name) : null,
        }),
      ),
      contentTypes: contentTypesRes.rows.map(
        (r: { id: string | number; name: string }) => ({
          id: Number(r.id),
          name: String(r.name || ""),
        }),
      ),
      venues: venuesRes.rows.map((r: { id: string | number; name: string }) => ({
        id: Number(r.id),
        name: String(r.name || ""),
      })),
      events: eventsRes.rows.map(
        (r: { id: string | number; name: string; short_name?: string | null }) => ({
          id: Number(r.id),
          name: String(r.name || ""),
          short_name: r.short_name ? String(r.short_name) : null,
        }),
      ),
    };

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
