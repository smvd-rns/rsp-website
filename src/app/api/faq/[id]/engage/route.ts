import { type NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth-server";
import { query } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`faq-engage:${ip}`, 40, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec) },
        },
      );
    }

    const { id } = await context.params;
    const faqId = Number(id);
    if (!Number.isInteger(faqId) || faqId <= 0) {
      return NextResponse.json({ error: "Invalid FAQ ID" }, { status: 400 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "view" | "like" | "bookmark";
      voterKey?: string;
    };

    if (body.action === "view") {
      const res = await query(
        `UPDATE prod.faqs
         SET view_count = view_count + 1
         WHERE id = $1
         RETURNING view_count, like_count`,
        [faqId],
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
      }
      return NextResponse.json(res.rows[0]);
    }

    if (body.action === "bookmark") {
      const session = await getSessionFromRequest(request);
      if (!session?.id) {
        return NextResponse.json({ guestOnly: true });
      }

      const userId = String(session.id);
      const existing = await query(
        `SELECT id FROM prod.faq_bookmarks WHERE faq_id = $1 AND user_id = $2`,
        [faqId, userId],
      );

      let bookmarked: boolean;
      if ((existing.rowCount ?? 0) > 0) {
        await query(
          `DELETE FROM prod.faq_bookmarks WHERE faq_id = $1 AND user_id = $2`,
          [faqId, userId],
        );
        bookmarked = false;
      } else {
        await query(
          `INSERT INTO prod.faq_bookmarks (faq_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT (faq_id, user_id) DO NOTHING`,
          [faqId, userId],
        );
        bookmarked = true;
      }

      return NextResponse.json({ bookmarked });
    }

    if (body.action === "like") {
      const session = await getSessionFromRequest(request);
      const voterKey = session?.id
        ? `user:${session.id}`
        : body.voterKey?.trim()
          ? `anon:${body.voterKey.trim().slice(0, 64)}`
          : null;

      if (!voterKey) {
        return NextResponse.json(
          { error: "Missing voterKey" },
          { status: 400 },
        );
      }

      const existing = await query(
        `SELECT id FROM prod.faq_likes WHERE faq_id = $1 AND voter_key = $2`,
        [faqId, voterKey],
      );

      let liked: boolean;
      if ((existing.rowCount ?? 0) > 0) {
        await query(
          `DELETE FROM prod.faq_likes WHERE faq_id = $1 AND voter_key = $2`,
          [faqId, voterKey],
        );
        liked = false;
      } else {
        await query(
          `INSERT INTO prod.faq_likes (faq_id, voter_key)
           VALUES ($1, $2)
           ON CONFLICT (faq_id, voter_key) DO NOTHING`,
          [faqId, voterKey],
        );
        liked = true;
      }

      const updated = await query(
        `UPDATE prod.faqs
         SET like_count = (SELECT count(*)::int FROM prod.faq_likes WHERE faq_id = $1)
         WHERE id = $1
         RETURNING like_count, view_count`,
        [faqId],
      );

      if (updated.rowCount === 0) {
        return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
      }

      return NextResponse.json({
        liked,
        like_count: updated.rows[0].like_count,
        view_count: updated.rows[0].view_count,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("[faq/engage] Error:", error);
    return NextResponse.json(
      { error: "Failed to record engagement" },
      { status: 500 },
    );
  }
}
