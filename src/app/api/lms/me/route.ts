import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest } from "@/lib/lms-auth";

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }

  const streakRes = await query(
    "SELECT current_streak, last_active_date FROM lms.user_streaks WHERE user_id = $1 LIMIT 1",
    [user.userId]
  );

  return NextResponse.json({
    user: {
      ...user,
      currentStreak: streakRes.rows[0]?.current_streak ?? 0,
      lastActiveDate: streakRes.rows[0]?.last_active_date ?? null,
    },
  });
};
