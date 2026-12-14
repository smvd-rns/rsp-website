import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

const DEFAULT_CONFIG = {
  heroTag: "Radheshyam Das Learning Academy",
  heroTitle: "Spiritual Courses & Study Programs",
  heroSubtitle:
    "Structured video lessons, self-paced quizzes, and verified completion certificates.",
  announcementText: "",
  showFeaturedCourses: true,
};

export const GET = async () => {
  try {
    const res = await query("SELECT config FROM lms.home_config WHERE id = 'default' LIMIT 1");
    return NextResponse.json({
      config: { ...DEFAULT_CONFIG, ...(res.rows[0]?.config ?? {}) },
    });
  } catch {
    return NextResponse.json({ config: DEFAULT_CONFIG });
  }
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await req.json();
  const res = await query(
    `INSERT INTO lms.home_config (id, config, updated_at)
     VALUES ('default', $1, NOW())
     ON CONFLICT (id) DO UPDATE SET config = $1, updated_at = NOW()
     RETURNING config`,
    [JSON.stringify(body.config ?? DEFAULT_CONFIG)]
  );
  return NextResponse.json({ config: res.rows[0].config });
};
