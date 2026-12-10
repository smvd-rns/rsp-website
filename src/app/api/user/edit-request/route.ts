import { type NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import pool from "@/lib/db";
import { getSessionFromRequest, setSessionCookie, signSessionToken } from "@/lib/auth-server";
import { sendNewRoleRequestEmailToAdmins } from "@/lib/email-service";

interface EditRequestBody {
  user_id?: string;
  name: string;
  phone?: string | null;
  temple?: string | null;
  ashram?: string | null;
  purpose?: string | null;
  authority_name?: string | null;
  authority_email?: string | null;
  authority_relationship?: string | null;
  requested_role_id?: number | null;
  reason?: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session?.userId && !session?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as EditRequestBody;
    const isAdmin = Number(session.role) === 1 || Number(session.role) === 8;
    let targetUserId = (!isAdmin || !body.user_id) ? session.userId : body.user_id;

    if (!targetUserId && session?.email) {
      const uRes = await pool.query(
        `SELECT id FROM rsp.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [session.email]
      );
      if (uRes.rows.length > 0) {
        targetUserId = String(uRes.rows[0].id);
      }
    }

    if (!targetUserId || !body.name) {
      return NextResponse.json(
        { error: "Missing required fields (name or valid user identification)" },
        { status: 400 },
      );
    }

    const isNumericId = /^\d+$/.test(String(targetUserId));
    const currentUserRes = isNumericId
      ? await pool.query(
          `SELECT role, ashram FROM rsp.users WHERE id = $1 LIMIT 1`,
          [targetUserId],
        )
      : await pool.query(
          `SELECT role, ashram FROM rsp.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
          [session?.email || targetUserId],
        );
    const currentUser = currentUserRes.rows[0];
    const currentRoleId =
      currentUser?.role != null ? Number(currentUser.role) : null;
    const currentAshramLower = (currentUser?.ashram || "").trim().toLowerCase();

    // 1. Only create an approval request & notify admins when actually requesting a
    //    Brahmacari (4) / Aspiring Brahmacari (7) role change that the user doesn't already have.
    //    (other roles/ashrams or profile-only edits update directly without admin approval)
    const requestedRoleId =
      body.requested_role_id != null ? Number(body.requested_role_id) : null;
    const ashramLower = (body.ashram || "").trim().toLowerCase();
    const isBrahmacariRequest =
      requestedRoleId === 4 || requestedRoleId === 7
        ? currentRoleId !== requestedRoleId
        : requestedRoleId === null &&
          ashramLower.includes("brahmac") &&
          currentAshramLower !== ashramLower;

    let savedPendingRequest: Record<string, unknown> | null = null;
    if (isBrahmacariRequest) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS rsp.user_edit_requests (
          id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id TEXT NOT NULL,
          name TEXT,
          phone TEXT,
          ashram TEXT,
          temple TEXT,
          purpose TEXT,
          authority_name TEXT,
          authority_email TEXT,
          authority_relationship TEXT,
          requested_role_id BIGINT,
          reason TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          review_comment TEXT,
          reviewed_at TIMESTAMPTZ,
          reviewed_by TEXT,
          requested_at TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // Check if user already has a pending request to prevent duplicate entries
      const existingPendingRes = await pool.query(
        `SELECT id, requested_role_id, ashram
         FROM rsp.user_edit_requests
         WHERE CAST(user_id AS TEXT) = $1 AND status = 'pending'
         ORDER BY requested_at DESC
         LIMIT 1`,
        [String(targetUserId)],
      );

      let requestId: string;
      let shouldNotifyAdmins = true;

      if (existingPendingRes.rows.length > 0) {
        const existing = existingPendingRes.rows[0];
        requestId = String(existing.id);

        // Avoid re-emailing admins if the exact same role/ashram is already pending
        const sameRole =
          Number(existing.requested_role_id || 0) ===
          Number(body.requested_role_id || 0);
        const sameAshram =
          (existing.ashram || "").toLowerCase() ===
          (body.ashram || "").toLowerCase();
        if (sameRole && sameAshram) {
          shouldNotifyAdmins = false;
        }

        const updatedReqRes = await pool.query(
          `UPDATE rsp.user_edit_requests SET
            name = $1,
            phone = $2,
            ashram = $3,
            temple = $4,
            purpose = $5,
            authority_name = $6,
            authority_email = $7,
            authority_relationship = $8,
            requested_role_id = $9,
            reason = $10,
            requested_at = NOW(),
            updated_at = NOW()
           WHERE id = $11
           RETURNING *`,
          [
            body.name.trim(),
            body.phone || null,
            body.ashram || null,
            body.temple || null,
            body.purpose || null,
            body.authority_name || null,
            body.authority_email || null,
            body.authority_relationship || null,
            body.requested_role_id || null,
            body.reason || null,
            requestId,
          ],
        );
        savedPendingRequest = updatedReqRes.rows[0] || null;

        // Clean up any older duplicate pending rows for the same user
        await pool.query(
          `DELETE FROM rsp.user_edit_requests
           WHERE CAST(user_id AS TEXT) = $1 AND status = 'pending' AND id <> $2`,
          [String(targetUserId), requestId],
        );
      } else {
        requestId = crypto.randomUUID();
        const insertedReqRes = await pool.query(
          `INSERT INTO rsp.user_edit_requests (
            id, user_id, name, phone, ashram, temple, purpose,
            authority_name, authority_email, authority_relationship,
            requested_role_id, reason, status, requested_at, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending', NOW(), NOW(), NOW())
          RETURNING *`,
          [
            requestId,
            String(targetUserId),
            body.name.trim(),
            body.phone || null,
            body.ashram || null,
            body.temple || null,
            body.purpose || null,
            body.authority_name || null,
            body.authority_email || null,
            body.authority_relationship || null,
            body.requested_role_id || null,
            body.reason || null,
          ],
        );
        savedPendingRequest = insertedReqRes.rows[0] || null;
      }

      if (shouldNotifyAdmins) {
        // Resolve requested role name for email
        let requestedRoleName = body.ashram || "Member";
        if (body.requested_role_id) {
          const roleRes = await pool.query(
            `SELECT name FROM rsp.roles WHERE id = $1 LIMIT 1`,
            [body.requested_role_id],
          );
          if (roleRes.rows[0]?.name) {
            requestedRoleName = roleRes.rows[0].name;
          }
        }

        let userEmail = session?.email || "";
        if (!userEmail) {
          const uEmailRes = await pool.query(
            `SELECT email FROM rsp.users WHERE CAST(id AS TEXT) = $1 LIMIT 1`,
            [String(targetUserId)],
          );
          userEmail = uEmailRes.rows[0]?.email || "";
        }

        // Send email to all admins (awaited so it completes before response finishes; internal try/catch prevents blocking DB save)
        await sendNewRoleRequestEmailToAdmins({
          userName: body.name.trim(),
          userEmail,
          phone: body.phone,
          temple: body.temple,
          ashram: body.ashram,
          requestedRoleName,
          purpose: body.purpose,
          authorityName: body.authority_name,
          authorityEmail: body.authority_email,
          authorityRelationship: body.authority_relationship,
        });
      }
    }

    // 2. Update user profile details in rsp.users
    let updateRes;
    if (isNumericId) {
      updateRes = await pool.query(
        `UPDATE rsp.users SET
          name = $1,
          phone = $2,
          temple = $3,
          ashram = $4,
          purpose = $5,
          authorityname = $6,
          authorityemail = $7,
          authorityrelationship = $8
         WHERE id = $9
         RETURNING *`,
        [
          body.name.trim(),
          body.phone || null,
          body.temple || null,
          body.ashram || "Visitor",
          body.purpose || null,
          body.authority_name || null,
          body.authority_email || null,
          body.authority_relationship || null,
          targetUserId,
        ]
      );
    } else {
      updateRes = await pool.query(
        `UPDATE rsp.users SET
          name = $1,
          phone = $2,
          temple = $3,
          ashram = $4,
          purpose = $5,
          authorityname = $6,
          authorityemail = $7,
          authorityrelationship = $8
         WHERE LOWER(email) = LOWER($9)
         RETURNING *`,
        [
          body.name.trim(),
          body.phone || null,
          body.temple || null,
          body.ashram || "Visitor",
          body.purpose || null,
          body.authority_name || null,
          body.authority_email || null,
          body.authority_relationship || null,
          session?.email || targetUserId,
        ]
      );
    }

    const updatedUser = updateRes.rows[0];

    // 3. Refresh session token if name or role updated
    const response = NextResponse.json({
      success: true,
      pendingRequest: savedPendingRequest,
      data: {
        id: String(targetUserId),
        name: body.name,
        phone: body.phone || null,
        temple: body.temple || null,
        ashram: body.ashram || "Visitor",
        purpose: body.purpose || null,
        authority_name: body.authority_name || null,
        authority_email: body.authority_email || null,
        authority_relationship: body.authority_relationship || null,
        role_id: updatedUser ? Number(updatedUser.role || 1) : 1,
        status: updatedUser?.status || "verified",
      },
    });

    if (session) {
      const newToken = await signSessionToken({
        userId: session.userId,
        email: session.email,
        name: body.name.trim(),
        role: updatedUser ? Number(updatedUser.role || 1) : session.role,
        avatarUrl: updatedUser?.avatar_url || session.avatarUrl,
        provider: session.provider,
      });
      setSessionCookie(response, newToken);
    }

    return response;
  } catch (err: any) {
    console.error("[Edit-Request Route Error]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to submit settings update." },
      { status: 500 }
    );
  }
}
