import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  COOKIE_NAME,
  getSessionFromRequest,
  verifySessionToken,
} from "@/lib/auth-server";
import { query } from "@/lib/db";

export type LmsRole = "admin" | "course_builder" | "evaluator" | "student";

export interface LmsUser {
  userId: number;
  email: string;
  name: string;
  platformRole: number;
  lmsRole: LmsRole;
  avatarUrl: string | null;
}

const LMS_ROLE_PRIORITY: Record<LmsRole, number> = {
  student: 1,
  evaluator: 2,
  course_builder: 3,
  admin: 4,
};

/**
 * Resolves the effective LMS role for an authenticated platform user.
 * Platform admins (rsp.users.role === 1) automatically receive LMS admin access.
 */
export const resolveLmsRole = async (
  userId: number,
  platformRole: number
): Promise<LmsRole> => {
  if (platformRole === 1) {
    return "admin";
  }

  try {
    const res = await query(
      "SELECT lms_role FROM lms.user_roles WHERE user_id = $1 LIMIT 1",
      [userId]
    );
    const assigned = res.rows[0]?.lms_role as LmsRole | undefined;
    if (assigned && assigned in LMS_ROLE_PRIORITY) {
      return assigned;
    }
  } catch {
    // Fallback to student if role lookup fails
  }

  return "student";
};

/**
 * Gets the authenticated LMS user from a NextRequest (for API route handlers).
 */
export const getLmsUserFromRequest = async (
  req: NextRequest
): Promise<LmsUser | null> => {
  const session = await getSessionFromRequest(req);
  if (!session) return null;

  const userId = Number(session.userId);
  if (!Number.isFinite(userId) || userId <= 0) return null;

  const lmsRole = await resolveLmsRole(userId, session.role);
  return {
    userId,
    email: session.email,
    name: session.name,
    platformRole: session.role,
    lmsRole,
    avatarUrl: session.avatarUrl ?? null,
  };
};

/**
 * Gets the authenticated LMS user from Next.js server cookies (for Server Components).
 */
export const getLmsUserFromCookies = async (): Promise<LmsUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  const userId = Number(session.userId);
  if (!Number.isFinite(userId) || userId <= 0) return null;

  const lmsRole = await resolveLmsRole(userId, session.role);
  return {
    userId,
    email: session.email,
    name: session.name,
    platformRole: session.role,
    lmsRole,
    avatarUrl: session.avatarUrl ?? null,
  };
};

/**
 * Checks whether a user has at least the required LMS role.
 */
export const hasLmsRole = (user: LmsUser | null, minRole: LmsRole): boolean => {
  if (!user) return false;
  return LMS_ROLE_PRIORITY[user.lmsRole] >= LMS_ROLE_PRIORITY[minRole];
};

/**
 * Updates a user's daily learning streak in lms.user_streaks.
 */
export const recordLearningActivity = async (userId: number): Promise<void> => {
  await query(
    `INSERT INTO lms.user_streaks (user_id, current_streak, last_active_date, updated_at)
     VALUES ($1, 1, CURRENT_DATE, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       current_streak = CASE
         WHEN lms.user_streaks.last_active_date = CURRENT_DATE THEN lms.user_streaks.current_streak
         WHEN lms.user_streaks.last_active_date = CURRENT_DATE - INTERVAL '1 day' THEN lms.user_streaks.current_streak + 1
         ELSE 1
       END,
       last_active_date = CURRENT_DATE,
       updated_at = NOW()`,
    [userId]
  );
};
