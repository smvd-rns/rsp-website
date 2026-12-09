import { type NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth-server";
import { query } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const session = await getSessionFromRequest(request);
    const voterParam = request.nextUrl.searchParams.get("voterKey")?.trim();
    const voterKey = session?.id
      ? `user:${session.id}`
      : voterParam
        ? `anon:${voterParam.slice(0, 64)}`
        : null;

    const likedRes = voterKey
      ? await query(`SELECT faq_id FROM prod.faq_likes WHERE voter_key = $1`, [
          voterKey,
        ])
      : { rows: [] };

    const bookmarkedRes = session?.id
      ? await query(
          `SELECT faq_id FROM prod.faq_bookmarks WHERE user_id = $1`,
          [String(session.id)],
        )
      : { rows: [] };

    return NextResponse.json({
      isAuthenticated: Boolean(session?.id),
      likedIds: likedRes.rows.map((r) => Number(r.faq_id)),
      bookmarkedIds: bookmarkedRes.rows.map((r) => Number(r.faq_id)),
    });
  } catch (error) {
    console.error("[faq/user-state] Error:", error);
    return NextResponse.json(
      { isAuthenticated: false, likedIds: [], bookmarkedIds: [] },
      { status: 200 },
    );
  }
}
