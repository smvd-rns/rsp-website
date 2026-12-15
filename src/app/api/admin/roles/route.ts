import { type NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth-server";
import pool from "@/lib/db";

const DEFAULT_ROLES = [
  { id: 1, name: "Administrator" },
  { id: 2, name: "Student" },
  { id: 3, name: "Leader" },
  { id: 4, name: "Brahmacari" },
  { id: 5, name: "BVP" },
  { id: 6, name: "Visitor" },
  { id: 7, name: "aspBrahmacari" },
  { id: 8, name: "Manager" },
];

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    const role = Number(session?.role || 0);
    if (!session || (role !== 1 && role !== 8)) {
      return NextResponse.json(
        { error: "Unauthorized: Admin access required" },
        { status: 403 },
      );
    }

    const res = await pool.query(
      "SELECT id, name FROM rsp.roles ORDER BY id ASC",
    );
    if (res.rows.length > 0) {
      return NextResponse.json({
        roles: res.rows.map((r: { id: number | string; name: string }) => ({
          id: Number(r.id),
          name: r.name,
        })),
      });
    }
    return NextResponse.json({ roles: DEFAULT_ROLES });
  } catch (err) {
    console.warn("[Admin Roles API] DB query error, using defaults:", err);
    return NextResponse.json({ roles: DEFAULT_ROLES });
  }
}
