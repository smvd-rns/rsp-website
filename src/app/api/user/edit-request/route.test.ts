import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
const mockGetSession = vi.fn();
const mockSignSession = vi.fn().mockResolvedValue("signed-token");
const mockSetCookie = vi.fn();
const mockSendAdminEmail = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/db", () => ({
  default: { query: mockQuery },
}));

vi.mock("@/lib/auth-server", () => ({
  getSessionFromRequest: mockGetSession,
  signSessionToken: mockSignSession,
  setSessionCookie: mockSetCookie,
}));

vi.mock("@/lib/email-service", () => ({
  sendNewRoleRequestEmailToAdmins: mockSendAdminEmail,
}));

describe("src/app/api/user/edit-request/route.ts suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      userId: "42",
      email: "devotee@example.com",
      name: "Devotee Das",
      role: 2,
    });
  });

  it("loads route module without crashing", async () => {
    const mod = await import("./route");
    expect(mod).toBeDefined();
  });

  it("creates a single pending request and emails admins when changing ashram to Brahmacari", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 2, ashram: "Student" }] }) // SELECT current user role & ashram
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({ rows: [] }) // SELECT existing pending
      .mockResolvedValueOnce({
        rows: [{ id: "req-1", user_id: "42", status: "pending", requested_role_id: 4 }],
      }) // INSERT
      .mockResolvedValueOnce({ rows: [{ name: "Brahmacari" }] }) // SELECT role name
      .mockResolvedValueOnce({ rows: [{ id: 42, role: 2, status: "verified" }] }); // UPDATE rsp.users

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Devotee Das",
        ashram: "Brahmacari",
        requested_role_id: 4,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockSendAdminEmail).toHaveBeenCalledTimes(1);
    expect(mockSendAdminEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        userName: "Devotee Das",
        userEmail: "devotee@example.com",
        ashram: "Brahmacari",
        requestedRoleName: "Brahmacari",
      }),
    );
  });

  it("updates existing pending request instead of creating duplicates and skips duplicate admin email for same role", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 2, ashram: "Student" }] }) // SELECT current user role & ashram
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({
        rows: [{ id: "req-existing", requested_role_id: 7, ashram: "Aspiring Brahmacari" }],
      }) // SELECT existing pending
      .mockResolvedValueOnce({
        rows: [{ id: "req-existing", user_id: "42", status: "pending", requested_role_id: 7 }],
      }) // UPDATE existing pending
      .mockResolvedValueOnce({ rows: [] }) // DELETE older duplicates
      .mockResolvedValueOnce({ rows: [{ id: 42, role: 2, status: "verified" }] }); // UPDATE rsp.users

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Devotee Das",
        ashram: "Aspiring Brahmacari",
        requested_role_id: 7,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.pendingRequest.id).toBe("req-existing");
    expect(mockSendAdminEmail).not.toHaveBeenCalled();
  });

  it("skips creating approval request and admin email for non-Brahmacari roles like Leader", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 2, ashram: "Grihastha" }] }) // SELECT current user role & ashram
      .mockResolvedValueOnce({
        rows: [{ id: 42, role: 3, status: "verified" }],
      }); // UPDATE rsp.users directly

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Leader Devotee",
        ashram: "Grihastha",
        requested_role_id: 3,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.pendingRequest).toBeNull();
    expect(mockSendAdminEmail).not.toHaveBeenCalled();
  });

  it("skips creating approval request and admin email when user already has Aspiring Brahmacari role", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 7, ashram: "Aspiring Brahmacari" }] }) // SELECT current user
      .mockResolvedValueOnce({
        rows: [{ id: 42, role: 7, status: "verified" }],
      }); // UPDATE rsp.users directly

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Updated Name",
        temple: "New Temple",
        ashram: "Aspiring Brahmacari",
        requested_role_id: 7,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.pendingRequest).toBeNull();
    expect(mockSendAdminEmail).not.toHaveBeenCalled();
  });

  it("skips creating approval request and admin email when user already has Brahmacari role", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 4, ashram: "Brahmacari" }] }) // SELECT current user
      .mockResolvedValueOnce({
        rows: [{ id: 42, role: 4, status: "verified" }],
      }); // UPDATE rsp.users directly

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Updated Brahmacari Name",
        phone: "9999999999",
        ashram: "Brahmacari",
        requested_role_id: 4,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.pendingRequest).toBeNull();
    expect(mockSendAdminEmail).not.toHaveBeenCalled();
  });

  it("creates pending request and emails admins when Aspiring Brahmacari changes to Brahmacari", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 7, ashram: "Aspiring Brahmacari" }] }) // SELECT current user
      .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
      .mockResolvedValueOnce({ rows: [] }) // SELECT existing pending
      .mockResolvedValueOnce({
        rows: [{ id: "req-2", user_id: "42", status: "pending", requested_role_id: 4 }],
      }) // INSERT
      .mockResolvedValueOnce({ rows: [{ name: "Brahmacari" }] }) // SELECT role name
      .mockResolvedValueOnce({ rows: [{ id: 42, role: 7, status: "verified" }] }); // UPDATE rsp.users

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Devotee Das",
        ashram: "Brahmacari",
        requested_role_id: 4,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.pendingRequest?.id).toBe("req-2");
    expect(mockSendAdminEmail).toHaveBeenCalledTimes(1);
  });

  it("preserves current ashram on rsp.users while Brahmacari role request is pending", async () => {
    const { POST } = await import("./route");

    mockQuery
      .mockResolvedValueOnce({ rows: [{ role: 2, ashram: "Student" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ id: "req-3", user_id: "42", status: "pending", requested_role_id: 4 }],
      })
      .mockResolvedValueOnce({ rows: [{ name: "Brahmacari" }] })
      .mockResolvedValueOnce({ rows: [{ id: 42, role: 2, ashram: "Student", status: "verified" }] });

    const req = new NextRequest("http://localhost:3000/api/user/edit-request", {
      method: "POST",
      body: JSON.stringify({
        name: "Devotee Das",
        ashram: "Brahmacari",
        requested_role_id: 4,
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.ashram).toBe("Student");
    const updateCall = mockQuery.mock.calls.at(-1);
    expect(updateCall?.[1]?.[3]).toBe("Student");
  });
});
