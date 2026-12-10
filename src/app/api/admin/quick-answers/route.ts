import crypto from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import {
  QUICK_ANSWER_TEMPLATES,
  type QuickAnswerTemplate,
} from "@/components/admin/queries/query-constants";
import { getSessionFromRequest } from "@/lib/auth-server";
import pool from "@/lib/db";

const ENSURE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS rsp.quick_answers (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    preview TEXT,
    content TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );
`;

const verifyAdminSession = async (req: NextRequest) => {
  const session = await getSessionFromRequest(req);
  const role = Number(session?.role || 0);
  const isAdmin = role === 1 || role === 8;
  return session && isAdmin ? session : null;
};

const buildPreview = (content: string, customPreview?: string | null) => {
  const trimmed = customPreview?.trim();
  if (trimmed) return trimmed;
  const plain = content
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 100 ? `${plain.slice(0, 97)}...` : plain;
};

const mapRow = (row: Record<string, unknown>): QuickAnswerTemplate => ({
  id: String(row.id),
  title: String(row.title ?? ""),
  category: String(row.category ?? "General"),
  preview: String(row.preview ?? ""),
  content: String(row.content ?? ""),
});

const seedDefaultQuickAnswers = async () => {
  for (let i = 0; i < QUICK_ANSWER_TEMPLATES.length; i++) {
    const t = QUICK_ANSWER_TEMPLATES[i];
    await pool.query(
      `INSERT INTO rsp.quick_answers (id, title, category, preview, content, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [t.id, t.title, t.category, t.preview, t.content, i],
    );
  }
};

export async function GET(req: NextRequest) {
  try {
    const session = await verifyAdminSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Admin access required" },
        { status: 403 },
      );
    }

    await pool.query(ENSURE_TABLE_SQL);

    let res = await pool.query(
      `SELECT id, title, category, preview, content
       FROM rsp.quick_answers
       ORDER BY sort_order ASC, created_at ASC`,
    );

    if (res.rows.length === 0) {
      await seedDefaultQuickAnswers();
      res = await pool.query(
        `SELECT id, title, category, preview, content
         FROM rsp.quick_answers
         ORDER BY sort_order ASC, created_at ASC`,
      );
    }

    return NextResponse.json({
      quickAnswers: res.rows.map((r) => mapRow(r as Record<string, unknown>)),
    });
  } catch (err) {
    console.error("[Admin Quick Answers GET Error]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load quick answers",
      },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await verifyAdminSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Admin access required" },
        { status: 403 },
      );
    }

    const body = (await req.json()) as {
      title?: string;
      category?: string;
      preview?: string;
      content?: string;
    };

    const title = body.title?.trim() || "";
    const content = body.content?.trim() || "";
    const category = body.category?.trim() || "General";

    if (!title || !content) {
      return NextResponse.json(
        { error: "Title and content are required" },
        { status: 400 },
      );
    }

    await pool.query(ENSURE_TABLE_SQL);

    const id = crypto.randomUUID();
    const preview = buildPreview(content, body.preview);
    const orderRes = await pool.query(
      `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM rsp.quick_answers`,
    );
    const nextOrder = Number(orderRes.rows[0]?.next_order ?? 0);

    const insertRes = await pool.query(
      `INSERT INTO rsp.quick_answers (id, title, category, preview, content, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
       RETURNING id, title, category, preview, content`,
      [id, title, category, preview, content, nextOrder],
    );

    return NextResponse.json(
      { quickAnswer: mapRow(insertRes.rows[0] as Record<string, unknown>) },
      { status: 201 },
    );
  } catch (err) {
    console.error("[Admin Quick Answers POST Error]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create quick answer",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await verifyAdminSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Admin access required" },
        { status: 403 },
      );
    }

    const body = (await req.json()) as {
      id?: string;
      title?: string;
      category?: string;
      preview?: string;
      content?: string;
    };

    const id = body.id?.trim() || "";
    const title = body.title?.trim() || "";
    const content = body.content?.trim() || "";
    const category = body.category?.trim() || "General";

    if (!id || !title || !content) {
      return NextResponse.json(
        { error: "ID, title, and content are required" },
        { status: 400 },
      );
    }

    await pool.query(ENSURE_TABLE_SQL);

    const preview = buildPreview(content, body.preview);
    const updateRes = await pool.query(
      `UPDATE rsp.quick_answers
       SET title = $1,
           category = $2,
           preview = $3,
           content = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, title, category, preview, content`,
      [title, category, preview, content, id],
    );

    if (updateRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Quick answer not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      quickAnswer: mapRow(updateRes.rows[0] as Record<string, unknown>),
    });
  } catch (err) {
    console.error("[Admin Quick Answers PATCH Error]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update quick answer",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await verifyAdminSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized: Admin access required" },
        { status: 403 },
      );
    }

    const id = req.nextUrl.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { error: "Quick answer ID is required" },
        { status: 400 },
      );
    }

    await pool.query(ENSURE_TABLE_SQL);
    const delRes = await pool.query(
      `DELETE FROM rsp.quick_answers WHERE id = $1 RETURNING id`,
      [id],
    );

    if (delRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Quick answer not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error("[Admin Quick Answers DELETE Error]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete quick answer",
      },
      { status: 500 },
    );
  }
}
