import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockResendSend = vi
  .fn()
  .mockResolvedValue({ data: { id: "msg_reject_123" }, error: null });

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: mockResendSend,
    };
  },
}));

describe("email-service", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      RESEND_API_KEY: "test_resend_key",
      NEXT_PUBLIC_SITE_URL: "https://radheshyamdas.com",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("sends rejection email with the reviewer reason included", async () => {
    const { sendRoleRejectedEmailToUser } = await import("./email-service");

    const res = await sendRoleRejectedEmailToUser({
      recipientEmail: "devotee@example.com",
      recipientName: "Bhakta Mohan",
      requestedRoleName: "Senior Devotee",
      reviewComment: "Please provide your temple authority contact.",
    });

    expect(res).toEqual({ sent: true });
    expect(mockResendSend).toHaveBeenCalledTimes(1);
    const args = mockResendSend.mock.calls[0][0];
    expect(args.to).toEqual(["devotee@example.com"]);
    expect(args.subject).toContain("Senior Devotee");
    expect(args.html).toContain("Bhakta Mohan");
    expect(args.html).toContain("not approved");
    expect(args.html).toContain(
      "Please provide your temple authority contact.",
    );
  });

  it("returns sent: false when recipientEmail is invalid", async () => {
    const { sendRoleRejectedEmailToUser } = await import("./email-service");

    const res = await sendRoleRejectedEmailToUser({
      recipientEmail: "",
      recipientName: "Bhakta Mohan",
      reviewComment: "Missing info",
    });

    expect(res.sent).toBe(false);
    expect(mockResendSend).not.toHaveBeenCalled();
  });

  it("strips trailing markdown hard-break backslashes from query reply emails", async () => {
    const { sendQueryReplyEmail } = await import("./email-service");

    const res = await sendQueryReplyEmail({
      recipientEmail: "devotee@example.com",
      recipientName: "Sankarsana nitai das",
      queryId: "12345678-abcd-efgh",
      subject: "Not able to download PPTs",
      replyMessage:
        "Hare Krishna Prabhu\\\n\\\nPlease try downloading again.\\\n\\\nYs\\\nMedia Team",
    });

    expect(res).toEqual({ sent: true });
    expect(mockResendSend).toHaveBeenCalledTimes(1);
    const args = mockResendSend.mock.calls[0][0];
    expect(args.html).toContain("Hare Krishna Prabhu");
    expect(args.html).toContain("Please try downloading again.");
    expect(args.html).toContain("Media Team");
    expect(args.html).not.toContain("Hare Krishna Prabhu\\");
    expect(args.html).not.toContain("Ys\\");
    expect(args.html).not.toContain(">\\<");
  });
});
