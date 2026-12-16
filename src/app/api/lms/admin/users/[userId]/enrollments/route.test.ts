import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockQuery = vi.fn();
const mockGetLmsUserFromRequest = vi.fn();
const mockHasLmsRole = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/lms-auth", () => ({
  getLmsUserFromRequest: (...args: unknown[]) =>
    mockGetLmsUserFromRequest(...args),
  hasLmsRole: (...args: unknown[]) => mockHasLmsRole(...args),
}));

import { DELETE, GET, POST } from "./route";

const makeContext = (userId: string) => ({
  params: Promise.resolve({ userId }),
});

describe("src/app/api/lms/admin/users/[userId]/enrollments/route.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLmsUserFromRequest.mockResolvedValue({
      userId: 1,
      lmsRole: "admin",
    });
    mockHasLmsRole.mockReturnValue(true);
  });

  it("GET returns 403 for non-admin", async () => {
    mockHasLmsRole.mockReturnValue(false);
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments",
    );
    const res = await GET(req, makeContext("42"));
    expect(res.status).toBe(403);
  });

  it("GET returns 400 for invalid userId", async () => {
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/abc/enrollments",
    );
    const res = await GET(req, makeContext("abc"));
    expect(res.status).toBe(400);
  });

  it("GET returns 404 when user is not found", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/999/enrollments",
    );
    const res = await GET(req, makeContext("999"));
    expect(res.status).toBe(404);
  });

  it("GET returns user enrollments and available courses", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { id: 42, name: "Agam", email: "agam@example.com", phone: null },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: "enr-1",
            course_id: "c-1",
            title: "Bhagavad Gita Basics",
            slug: "bg-basics",
            amount_paid: "500",
            price: "500",
            percent_complete: "50",
            lessons_completed: "3",
            total_lessons: "6",
            course_status: "published",
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: "c-2",
            title: "Meditation 101",
            slug: "meditation-101",
            price: "0",
            status: "published",
            total_lessons: "4",
          },
        ],
      });

    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments",
    );
    const res = await GET(req, makeContext("42"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.id).toBe(42);
    expect(body.enrollments).toHaveLength(1);
    expect(body.enrollments[0].amount_paid).toBe(500);
    expect(body.availableCourses).toHaveLength(1);
    expect(body.availableCourses[0].title).toBe("Meditation 101");
  });

  it("POST returns 400 when courseId is missing", async () => {
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    );
    const res = await POST(req, makeContext("42"));
    expect(res.status).toBe(400);
  });

  it("POST enrolls user in course", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 42 }] })
      .mockResolvedValueOnce({
        rows: [{ id: "c-2", title: "Meditation 101", total_lessons: 4 }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments",
      {
        method: "POST",
        body: JSON.stringify({ courseId: "c-2" }),
      },
    );
    const res = await POST(req, makeContext("42"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      enrolled: true,
      courseId: "c-2",
      courseTitle: "Meditation 101",
    });
    expect(mockQuery).toHaveBeenCalledTimes(4);
  });

  it("DELETE returns 404 when active enrollment is not found", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments?courseId=c-1",
      { method: "DELETE" },
    );
    const res = await DELETE(req, makeContext("42"));
    expect(res.status).toBe(404);
  });

  it("DELETE cancels active enrollment", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "enr-1" }] });
    const req = new NextRequest(
      "http://localhost/api/lms/admin/users/42/enrollments?courseId=c-1",
      { method: "DELETE" },
    );
    const res = await DELETE(req, makeContext("42"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ removed: true, courseId: "c-1" });
  });
});
