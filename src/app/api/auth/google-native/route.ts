import { type NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { setSessionCookie, signSessionToken } from "@/lib/auth-server";

const DEFAULT_GOOGLE_CLIENT_ID =
  "760360904720-sh0rc0h7nnsmfiof0dfk1m8emq1klg26.apps.googleusercontent.com";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const idToken = typeof body?.idToken === "string" ? body.idToken.trim() : "";

    if (!idToken) {
      return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
    }

    const clientId =
      process.env.GOOGLE_AUTH_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_AUTH_CLIENT_ID ||
      DEFAULT_GOOGLE_CLIENT_ID;

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { cache: "no-store" }
    );

    if (!verifyRes.ok) {
      return NextResponse.json(
        { error: "Invalid Google ID token" },
        { status: 401 }
      );
    }

    const tokenInfo = await verifyRes.json();

    if (tokenInfo.aud !== clientId) {
      return NextResponse.json(
        { error: "Google token audience mismatch" },
        { status: 401 }
      );
    }

    if (
      tokenInfo.email_verified !== true &&
      tokenInfo.email_verified !== "true"
    ) {
      return NextResponse.json(
        { error: "Google email is not verified" },
        { status: 401 }
      );
    }

    const email = tokenInfo.email?.toLowerCase()?.trim();
    const name = tokenInfo.name || email?.split("@")[0] || "Devotee";
    const profileImage = tokenInfo.picture || null;

    if (!email) {
      return NextResponse.json(
        { error: "No email in Google token" },
        { status: 400 }
      );
    }

    let userResDb = await pool.query(
      `SELECT * FROM rsp.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email]
    );

    if (userResDb.rows.length === 0) {
      const idRes = await pool.query(
        `SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM rsp.users`
      );
      const nextId = Number(idRes.rows[0].next_id);

      await pool.query(
        `INSERT INTO rsp.users (id, email, name, role, status, avatar_url)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [nextId, email, name, 2, "verified", profileImage]
      );

      userResDb = await pool.query(
        `SELECT * FROM rsp.users WHERE id = $1`,
        [nextId]
      );
    } else if (profileImage && !userResDb.rows[0].avatar_url) {
      await pool.query(
        `UPDATE rsp.users SET avatar_url = $1 WHERE id = $2`,
        [profileImage, userResDb.rows[0].id]
      );
    }

    const user = userResDb.rows[0];
    const avatarUrl = user.avatar_url || profileImage;

    const sessionToken = await signSessionToken({
      userId: String(user.id),
      email: user.email,
      name: user.name,
      role: Number(user.role || 1),
      avatarUrl,
      provider: "google",
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        id: String(user.id),
        email: user.email,
        name: user.name,
        role: Number(user.role || 1),
        avatarUrl,
      },
    });
    setSessionCookie(response, sessionToken);

    return response;
  } catch (error: any) {
    console.error("[Google Native Auth Exception]", error);
    return NextResponse.json(
      { error: error?.message || "Native Google authentication failed" },
      { status: 500 }
    );
  }
}
