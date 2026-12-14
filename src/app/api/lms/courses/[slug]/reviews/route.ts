import { type NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

const resolveCourseId = async (slugOrId: string): Promise<string | null> => {
  const res = await query(
    "SELECT id FROM lms.courses WHERE slug = $1 OR id::text = $1 LIMIT 1",
    [slugOrId]
  );
  return res.rows[0]?.id ? String(res.rows[0].id) : null;
};

const fetchReviewsPayload = async (courseId: string, userId: number | null) => {
  const [reviewsRes, statsRes] = await Promise.all([
    query(
      `SELECT r.id, r.course_id, r.user_id, r.rating, r.comment, r.created_at, r.updated_at,
              COALESCE(u.name, 'Student') AS user_name
       FROM lms.course_reviews r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.course_id = $1
       ORDER BY r.updated_at DESC`,
      [courseId]
    ),
    query(
      `SELECT ROUND(AVG(rating)::numeric, 1)::float AS avg_rating,
              COUNT(*)::int AS review_count
       FROM lms.course_reviews
       WHERE course_id = $1`,
      [courseId]
    ),
  ]);

  const reviews = reviewsRes.rows.map((r) => ({
    id: String(r.id),
    course_id: String(r.course_id),
    user_id: Number(r.user_id),
    user_name: String(r.user_name || "Student"),
    rating: Number(r.rating),
    comment: r.comment ? String(r.comment) : null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  const myReview = userId
    ? reviews.find((r) => r.user_id === userId) ?? null
    : null;

  return {
    reviews,
    avgRating:
      statsRes.rows[0]?.avg_rating !== null && statsRes.rows[0]?.avg_rating !== undefined
        ? Number(statsRes.rows[0].avg_rating)
        : null,
    reviewCount: Number(statsRes.rows[0]?.review_count ?? 0),
    myReview,
  };
};

export const GET = async (req: NextRequest, context: RouteContext) => {
  try {
    const { slug } = await context.params;
    const courseId = await resolveCourseId(slug);
    if (!courseId) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }
    const user = await getLmsUserFromRequest(req);
    const payload = await fetchReviewsPayload(courseId, user?.userId ?? null);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("GET /api/lms/courses/[slug]/reviews error:", error);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
};

export const POST = async (req: NextRequest, context: RouteContext) => {
  try {
    const user = await getLmsUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Please sign in to leave a review" }, { status: 401 });
    }

    const { slug } = await context.params;
    const courseId = await resolveCourseId(slug);
    if (!courseId) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    const isAdmin = hasLmsRole(user, "admin");
    if (!isAdmin) {
      const enr = await query(
        "SELECT 1 FROM lms.enrollments WHERE course_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1",
        [courseId, user.userId]
      );
      if (enr.rows.length === 0) {
        return NextResponse.json(
          { error: "Enroll in this course first to leave a rating and review." },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const rating = Math.round(Number(body.rating ?? 0));
    const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1500) : "";

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be between 1 and 5 stars" }, { status: 400 });
    }

    await query(
      `INSERT INTO lms.course_reviews (course_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (course_id, user_id)
       DO UPDATE SET rating = EXCLUDED.rating,
                     comment = EXCLUDED.comment,
                     updated_at = NOW()`,
      [courseId, user.userId, rating, comment || null]
    );

    const payload = await fetchReviewsPayload(courseId, user.userId);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("POST /api/lms/courses/[slug]/reviews error:", error);
    return NextResponse.json({ error: "Failed to submit review" }, { status: 500 });
  }
};
