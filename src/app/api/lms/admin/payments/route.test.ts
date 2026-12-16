import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockQuery = vi.fn();
const mockGetLmsUserFromRequest = vi.fn();
const mockHasLmsRole = vi.fn();
const mockEnsurePackagesSchema = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/lms-auth", () => ({
  getLmsUserFromRequest: (...args: unknown[]) =>
    mockGetLmsUserFromRequest(...args),
  hasLmsRole: (...args: unknown[]) => mockHasLmsRole(...args),
}));

vi.mock("@/lib/lms-packages-schema", () => ({
  ensurePackagesSchema: () => mockEnsurePackagesSchema(),
}));

import { GET } from "./route";

describe("src/app/api/lms/admin/payments/route.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLmsUserFromRequest.mockResolvedValue({
      userId: 1,
      lmsRole: "admin",
    });
    mockHasLmsRole.mockReturnValue(true);
    mockEnsurePackagesSchema.mockResolvedValue(undefined);
  });

  it("returns 403 for non-admin", async () => {
    mockHasLmsRole.mockReturnValue(false);
    const req = new NextRequest("http://localhost/api/lms/admin/payments");
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("applies pagination (20/50/100) and filters", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ total_income: "1500", total_sales: 3, total_discount: "200" }],
      })
      .mockResolvedValueOnce({ rows: [{ total: 45 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: "pay-1",
            student_name: "Agam",
            student_email: "agam@example.com",
            course_title: "Self Development",
            final_amount: "500",
            original_amount: "500",
            discount_amount: "0",
            status: "success",
            created_at: "2026-12-10T00:00:00Z",
          },
        ],
      });

    const req = new NextRequest(
      "http://localhost/api/lms/admin/payments?q=agam&status=success&type=paid&coupon=without_coupon&from=2026-12-01&to=2026-12-16&page=2&limit=50",
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.total).toBe(45);
    expect(body.page).toBe(2);
    expect(body.limit).toBe(50);
    expect(body.summary).toEqual({
      totalIncome: 1500,
      totalSales: 3,
      totalDiscount: 200,
    });
    expect(body.payments).toHaveLength(1);

    const txSql = String(mockQuery.mock.calls[2][0]);
    expect(txSql).toContain("LIMIT 50 OFFSET 50");
    expect(txSql).toContain("p.final_amount > 0");
    expect(txSql).toContain("p.coupon_id IS NULL");
  });
});
