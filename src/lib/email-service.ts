import { setDefaultResultOrder } from "dns";
import nodemailer from "nodemailer";
import pool from "@/lib/db";
import { categoryPath } from "@/lib/utils";
import type { QueryAttachment } from "@/types";

// Force Node to prefer IPv4 DNS resolution (avoids broken IPv6 routing on hosting droplets)
setDefaultResultOrder("ipv4first");

const stripQuotes = (val?: string) => (val || "").trim().replace(/^"|"$/g, "");

const getTransporter = (override?: { port?: number; secure?: boolean }) => {
  const host = stripQuotes(process.env.SMTP_HOST) || "smtp.gmail.com";
  const user = stripQuotes(process.env.SMTP_USER) || "manager@voicepune.com";
  const pass = stripQuotes(process.env.SMTP_PASS);

  if (!override && host.includes("gmail")) {
    return nodemailer.createTransport({
      service: "gmail",
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 15000,
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    host,
    port: override?.port ?? Number(stripQuotes(process.env.SMTP_PORT) || 587),
    secure: override?.secure ?? stripQuotes(process.env.SMTP_SECURE) === "true",
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 15000,
    auth: { user, pass },
  });
};

const FROM_EMAIL =
  stripQuotes(process.env.SMTP_FROM_EMAIL) ||
  '"Radheshyam Das Media" <manager@voicepune.com>';

const RESEND_FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || "RSP Admin <noreply@radheshyamdas.com>";

/**
 * Unified email delivery:
 * 1. Uses VERCEL_EMAIL_SERVICE_URL (Gmail SMTP microservice over HTTPS 443) when set,
 *    avoiding DigitalOcean's outbound SMTP port blocks.
 * 2. Uses Resend HTTPS API when RESEND_API_KEY is set.
 * 3. Falls back to direct Gmail/SMTP with automatic port 465 retry on timeout.
 */
async function deliverEmail(options: {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
}) {
  const fromAddress = options.from || FROM_EMAIL;
  const serviceUrl = stripQuotes(process.env.VERCEL_EMAIL_SERVICE_URL);
  if (serviceUrl) {
    const apiKey = stripQuotes(process.env.EMAIL_API_KEY);
    const res = await fetch(serviceUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        to: options.to,
        subject: options.subject,
        html: options.html,
        from: fromAddress,
        ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Email microservice failed (${res.status}): ${errText || res.statusText}`,
      );
    }
    return res.json().catch(() => ({ ok: true }));
  }

  if (process.env.RESEND_API_KEY) {
    const { Resend } = await import("resend");
    const resend = new Resend(process.env.RESEND_API_KEY);
    const recipients = Array.isArray(options.to) ? options.to : [options.to];
    const result = await resend.emails.send({
      from: RESEND_FROM_EMAIL,
      to: recipients,
      subject: options.subject,
      html: options.html,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    });
    if (result.error) {
      throw new Error(result.error.message || "Resend email delivery failed");
    }
    return result;
  }

  try {
    const transporter = getTransporter();
    return await transporter.sendMail({
      from: fromAddress,
      to: options.to,
      subject: options.subject,
      html: options.html,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const configuredPort = Number(process.env.SMTP_PORT || 587);
    if (
      configuredPort !== 465 &&
      (msg.toLowerCase().includes("timeout") || msg.includes("ETIMEDOUT"))
    ) {
      const fallbackTransporter = getTransporter({ port: 465, secure: true });
      return fallbackTransporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
        ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      });
    }
    throw err;
  }
}

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://radheshyamdas.com";

const escapeHtml = (str: string | null | undefined): string => {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

/**
 * 1. Notify Admins when a user submits a Role Upgrade Request
 */
export async function sendNewRoleRequestEmailToAdmins(details: {
  userName: string;
  userEmail: string;
  phone?: string | null;
  temple?: string | null;
  ashram?: string | null;
  requestedRoleName?: string | null;
  purpose?: string | null;
  authorityName?: string | null;
  authorityEmail?: string | null;
  authorityRelationship?: string | null;
}) {
  try {
    // 1. Fetch all admin emails from rsp.users where role IN (1, 8)
    const adminRes = await pool.query(
      `SELECT email, name FROM rsp.users WHERE role IN (1, 8) AND email IS NOT NULL;`
    );

    const rawAdminEmails = adminRes.rows
      .map((r: { email: string }) => r.email?.trim().toLowerCase())
      .filter((e: string) => Boolean(e) && e.includes("@"));

    // Add manager email fallback if not in list
    if (process.env.SMTP_USER && process.env.SMTP_USER.includes("@")) {
      rawAdminEmails.push(process.env.SMTP_USER.trim().toLowerCase());
    }

    const adminEmails = Array.from(new Set(rawAdminEmails));

    if (adminEmails.length === 0) {
      console.warn("[EmailService] No admin emails found to send notification.");
      return;
    }

    const adminUrl = `${SITE_URL.replace(/\/+$/, "")}/admin/users?tab=requests`;
    const roleLabel =
      details.requestedRoleName || details.ashram || "Elevated Access";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Role Upgrade Request</title>
</head>
<body style="margin: 0; padding: 0; background-color: #fdfaf6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d1810;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdfaf6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1.5px solid rgba(139, 90, 43, 0.25); overflow: hidden; box-shadow: 0 4px 20px -2px rgba(139, 90, 43, 0.08);">
          
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 6px; background: linear-gradient(90deg, #c2410c 0%, #ea580c 50%, #d97706 100%);"></td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 28px 28px 20px; background: linear-gradient(180deg, #fff9f2 0%, #ffffff 100%); border-bottom: 1px solid #f3e8dc; text-align: center;">
              <h1 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800; color: #9a3412; letter-spacing: -0.5px;">
                New Role Upgrade Request
              </h1>
              <p style="margin: 0; font-size: 13px; color: #78350f; font-weight: 500;">
                HG Radheshyam Das Spiritual Discourses • Admin Portal
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 24px 28px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #3c1e11;">
                Hare Krishna Admins,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #5c321e;">
                <strong>${escapeHtml(details.userName)}</strong> is requesting the <strong>${escapeHtml(roleLabel)}</strong> role on the portal. Please review their details below and approve their request:
              </p>

              <!-- Devotee Details Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdf8f3; border-radius: 12px; border: 1px solid #fed7aa; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="6" border="0">
                      <tr>
                        <td width="38%" style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Devotee Name</td>
                        <td style="font-size: 14px; font-weight: 700; color: #1c1917;">${escapeHtml(details.userName)}</td>
                      </tr>
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Email Address</td>
                        <td style="font-size: 13px; color: #1c1917;">${escapeHtml(details.userEmail)}</td>
                      </tr>
                      ${details.phone ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Phone Number</td>
                        <td style="font-size: 13px; color: #1c1917;">${escapeHtml(details.phone)}</td>
                      </tr>` : ""}
                      ${details.temple ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Temple / Center</td>
                        <td style="font-size: 13px; color: #1c1917;">${escapeHtml(details.temple)}</td>
                      </tr>` : ""}
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Requested Role</td>
                        <td style="font-size: 14px; font-weight: 700; color: #c2410c;">
                          <span style="background-color: #ffedd5; padding: 3px 8px; border-radius: 6px; border: 1px solid #fdba74;">
                            ${escapeHtml(details.requestedRoleName || details.ashram || "Elevated Access")}
                          </span>
                        </td>
                      </tr>
                      ${details.ashram ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Ashram Status</td>
                        <td style="font-size: 13px; color: #1c1917;">${escapeHtml(details.ashram)}</td>
                      </tr>` : ""}
                      ${details.authorityName ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Spiritual Mentor</td>
                        <td style="font-size: 13px; color: #1c1917;">
                          ${escapeHtml(details.authorityName)} ${details.authorityRelationship ? `(${escapeHtml(details.authorityRelationship)})` : ""}
                          ${details.authorityEmail ? `<br><span style="font-size: 11px; color: #78350f;">${escapeHtml(details.authorityEmail)}</span>` : ""}
                        </td>
                      </tr>` : ""}
                      ${details.purpose ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #9a3412; text-transform: uppercase;">Reason / Purpose</td>
                        <td style="font-size: 13px; color: #44403c; line-height: 1.5;">${escapeHtml(details.purpose)}</td>
                      </tr>` : ""}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0 16px;">
                <tr>
                  <td align="center">
                    <a href="${adminUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 13px 32px; border-radius: 9999px; box-shadow: 0 4px 14px -1px rgba(194, 65, 12, 0.4); text-align: center;">
                      Review &amp; Approve in Admin Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 28px; background-color: #faf5ee; border-top: 1px solid #f3e8dc; text-align: center; font-size: 11px; color: #854d0e; line-height: 1.5;">
              This notification was generated automatically by the Radheshyam Das Media Access Control System.<br>
              &copy; ${new Date().getFullYear()} Radheshyam Das Spiritual Discourses. All rights reserved.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    await deliverEmail({
      to: adminEmails,
      subject: `Approval Needed: ${details.userName} requested ${roleLabel} access`,
      html,
    });

    console.log(
      `[EmailService] Sent new role request alert to ${adminEmails.length} admin(s).`
    );
  } catch (err: unknown) {
    console.error("[EmailService] Failed to send admin role request email:", err);
  }
}

/**
 * 2. Notify User when Admin Approves their Role Access Request
 */
export async function sendRoleApprovedEmailToUser(details: {
  recipientEmail: string;
  recipientName: string;
  approvedRoleName: string;
  ashram?: string | null;
  reviewComment?: string | null;
}): Promise<{ sent: boolean; error?: string }> {
  try {
    if (!details.recipientEmail || !details.recipientEmail.includes("@")) {
      console.warn("[EmailService] Invalid recipient email for approval notice.");
      return { sent: false, error: "Invalid recipient email" };
    }

    if (
      !process.env.VERCEL_EMAIL_SERVICE_URL &&
      !process.env.RESEND_API_KEY &&
      !process.env.SMTP_PASS
    ) {
      console.warn(
        "[EmailService] Neither VERCEL_EMAIL_SERVICE_URL, RESEND_API_KEY, nor SMTP_PASS is configured.",
      );
      return {
        sent: false,
        error: "Email service is not configured on server",
      };
    }

    const portalUrl = SITE_URL.replace(/\/+$/, "");
    const siteHost = portalUrl.replace(/^https?:\/\//, "");
    const siteName = "Radheshyam Das Spiritual Discourses";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Role Access Approved</title>
</head>
<body style="margin: 0; padding: 0; background-color: #fdfaf6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d1810;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdfaf6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1.5px solid rgba(139, 90, 43, 0.25); overflow: hidden; box-shadow: 0 4px 20px -2px rgba(139, 90, 43, 0.08);">
          
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 6px; background: linear-gradient(90deg, #16a34a 0%, #22c55e 50%, #15803d 100%);"></td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 32px 28px 24px; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%); border-bottom: 1px solid #dcfce7; text-align: center;">
              <div style="display: inline-block; width: 56px; height: 56px; line-height: 56px; border-radius: 50%; background-color: #dcfce7; border: 2px solid #86efac; color: #16a34a; font-size: 28px; margin-bottom: 12px;">
                &#10003;
              </div>
              <h1 style="margin: 0 0 6px 0; font-size: 23px; font-weight: 800; color: #166534; letter-spacing: -0.5px;">
                Access Request Approved!
              </h1>
              <p style="margin: 0; font-size: 13px; color: #15803d; font-weight: 500;">
                HG Radheshyam Das Spiritual Discourses
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 28px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1c1917;">
                Hare Krishna <strong>${escapeHtml(details.recipientName || "Devotee")}</strong>,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #44403c;">
                Please accept our humble obeisances. All glories to Srila Prabhupada.
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #44403c;">
                We are pleased to inform you that your request for <strong>${escapeHtml(details.approvedRoleName)}</strong> has been <strong>reviewed and approved</strong>! Please access <strong>${siteName}</strong> (<a href="${portalUrl}" style="color: #15803d; font-weight: 600; text-decoration: none;">${escapeHtml(siteHost)}</a>) with your updated privileges.
              </p>

              <!-- Approval Summary Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f0fdf4; border-radius: 12px; border: 1.5px solid #bbf7d0; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 18px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="6" border="0">
                      <tr>
                        <td width="36%" style="font-size: 12px; font-weight: bold; color: #166534; text-transform: uppercase;">Assigned Role</td>
                        <td style="font-size: 15px; font-weight: 800; color: #15803d;">
                          <span style="background-color: #dcfce7; padding: 4px 10px; border-radius: 6px; border: 1px solid #86efac;">
                            ${escapeHtml(details.approvedRoleName)}
                          </span>
                        </td>
                      </tr>
                      ${details.ashram ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #166534; text-transform: uppercase;">Ashram Status</td>
                        <td style="font-size: 14px; font-weight: 600; color: #1c1917;">${escapeHtml(details.ashram)}</td>
                      </tr>` : ""}
                      ${details.reviewComment ? `
                      <tr>
                        <td style="font-size: 12px; font-weight: bold; color: #166534; text-transform: uppercase;">Admin Note</td>
                        <td style="font-size: 13px; color: #44403c; line-height: 1.5;">${escapeHtml(details.reviewComment)}</td>
                      </tr>` : ""}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Unlocked Access Benefits -->
              <div style="background-color: #fff9f2; border-left: 4px solid #ea580c; border-radius: 4px; padding: 14px 16px; margin-bottom: 28px;">
                <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #9a3412;">
                  Unlocked Spiritual Access
                </p>
                <p style="margin: 0; font-size: 12.5px; color: #78350f; line-height: 1.5;">
                  You now have access to confidential seminar recordings, study guides, and leadership archives corresponding to your role. Your session will refresh automatically upon next login.
                </p>
              </div>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0 16px;">
                <tr>
                  <td align="center">
                      <a href="${portalUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 14px 34px; border-radius: 9999px; box-shadow: 0 4px 14px -1px rgba(22, 163, 74, 0.4); text-align: center;">
                        Access ${escapeHtml(siteHost)} &rarr;
                      </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Spiritual Footer -->
          <tr>
            <td style="padding: 24px 28px; background-color: #faf5ee; border-top: 1px solid #f3e8dc; text-align: center; font-size: 12px; color: #854d0e; line-height: 1.6;">
              <em>&ldquo;Hearing spiritual sound vibrations purifies the heart and awakens eternal love for the Supreme Lord.&rdquo;</em><br>
              <span style="font-weight: 700;">— HG Radheshyam Das</span><br><br>
              <span style="font-size: 11px; color: #a16207;">&copy; ${new Date().getFullYear()} Radheshyam Das Spiritual Discourses. All rights reserved.</span>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    await deliverEmail({
      to: details.recipientEmail,
      subject: `Your ${details.approvedRoleName} Request Has Been Approved — ${siteName}`,
      html,
    });

    console.log(
      `[EmailService] Sent approval confirmation email to ${details.recipientEmail}`
    );
    return { sent: true };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Unknown SMTP error";
    console.error("[EmailService] Failed to send approval email to user:", err);
    return { sent: false, error: errMsg };
  }
}

/**
 * 2b. Notify User when Admin Rejects their Role Access Request
 */
export async function sendRoleRejectedEmailToUser(details: {
  recipientEmail: string;
  recipientName: string;
  requestedRoleName?: string;
  reviewComment?: string | null;
}): Promise<{ sent: boolean; error?: string }> {
  try {
    if (!details.recipientEmail || !details.recipientEmail.includes("@")) {
      console.warn(
        "[EmailService] Invalid recipient email for rejection notice.",
      );
      return { sent: false, error: "Invalid recipient email" };
    }

    if (
      !process.env.VERCEL_EMAIL_SERVICE_URL &&
      !process.env.RESEND_API_KEY &&
      !process.env.SMTP_PASS
    ) {
      console.warn(
        "[EmailService] Neither VERCEL_EMAIL_SERVICE_URL, RESEND_API_KEY, nor SMTP_PASS is configured.",
      );
      return {
        sent: false,
        error: "Email service is not configured on server",
      };
    }

    const portalUrl = SITE_URL.replace(/\/+$/, "");
    const siteHost = portalUrl.replace(/^https?:\/\//, "");
    const siteName = "Radheshyam Das Spiritual Discourses";
    const roleLabel = details.requestedRoleName || "Access";
    const reason = details.reviewComment?.trim();

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Update on Your Access Request</title>
</head>
<body style="margin: 0; padding: 0; background-color: #fdfaf6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d1810;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdfaf6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1.5px solid rgba(139, 90, 43, 0.25); overflow: hidden; box-shadow: 0 4px 20px -2px rgba(139, 90, 43, 0.08);">
          
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 6px; background: linear-gradient(90deg, #dc2626 0%, #ef4444 50%, #b91c1c 100%);"></td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 32px 28px 24px; background: linear-gradient(180deg, #fef2f2 0%, #ffffff 100%); border-bottom: 1px solid #fee2e2; text-align: center;">
              <h1 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800; color: #991b1b; letter-spacing: -0.5px;">
                Update on Your Access Request
              </h1>
              <p style="margin: 0; font-size: 13px; color: #b91c1c; font-weight: 500;">
                HG Radheshyam Das Spiritual Discourses
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 28px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1c1917;">
                Hare Krishna <strong>${escapeHtml(details.recipientName || "Devotee")}</strong>,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #44403c;">
                Please accept our humble obeisances. All glories to Srila Prabhupada.
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #44403c;">
                Thank you for submitting your request for <strong>${escapeHtml(roleLabel)}</strong> on <strong>${siteName}</strong>. After review, your request was <strong>not approved</strong> at this time.
              </p>

              ${reason ? `
              <!-- Rejection Reason Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fef2f2; border-radius: 12px; border: 1.5px solid #fecaca; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 18px;">
                    <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: bold; color: #991b1b; text-transform: uppercase;">
                      Reason / Reviewer Note
                    </p>
                    <p style="margin: 0; font-size: 14px; color: #44403c; line-height: 1.6;">
                      ${escapeHtml(reason)}
                    </p>
                  </td>
                </tr>
              </table>` : ""}

              <p style="margin: 0 0 20px 0; font-size: 13px; line-height: 1.6; color: #57534e;">
                If you have updated details or would like to submit a new request later, you can visit <a href="${portalUrl}" style="color: #9a3412; font-weight: 600; text-decoration: none;">${escapeHtml(siteHost)}</a>.
              </p>
            </td>
          </tr>

          <!-- Spiritual Footer -->
          <tr>
            <td style="padding: 24px 28px; background-color: #faf5ee; border-top: 1px solid #f3e8dc; text-align: center; font-size: 12px; color: #854d0e; line-height: 1.6;">
              <em>&ldquo;Hearing spiritual sound vibrations purifies the heart and awakens eternal love for the Supreme Lord.&rdquo;</em><br>
              <span style="font-weight: 700;">— HG Radheshyam Das</span><br><br>
              <span style="font-size: 11px; color: #a16207;">&copy; ${new Date().getFullYear()} Radheshyam Das Spiritual Discourses. All rights reserved.</span>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    await deliverEmail({
      to: details.recipientEmail,
      subject: `Update on Your ${roleLabel} Request — ${siteName}`,
      html,
    });

    console.log(
      `[EmailService] Sent rejection notification email to ${details.recipientEmail}`,
    );
    return { sent: true };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Unknown SMTP error";
    console.error("[EmailService] Failed to send rejection email to user:", err);
    return { sent: false, error: errMsg };
  }
}

/**
 * 3. Send custom or system email (e.g. from Admin User Management)
 */
export async function sendSystemEmail(options: {
  to: string;
  subject: string;
  html: string;
}) {
  return deliverEmail(options);
}

const resolveAbsoluteUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = SITE_URL.replace(/\/$/, "");
  return `${base}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
};

const formatInlineMarkdownToHtml = (line: string): string => {
  const escaped = escapeHtml(line);
  return escaped
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, url: string) => {
      const safeHref = escapeHtml(resolveAbsoluteUrl(url));
      return `<a href="${safeHref}" style="color: #c2410c; font-weight: 600; text-decoration: underline;">${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(
      /`([^`]+)`/g,
      '<code style="background-color: #f5f5f4; padding: 2px 5px; border-radius: 4px; font-size: 13px; color: #292524;">$1</code>',
    );
};

const markdownToEmailHtml = (markdown: string): string => {
  if (!markdown.trim()) return "";
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        `<ul style="margin: 8px 0 12px 0; padding-left: 20px; color: #292524;">${listItems.join("")}</ul>`,
      );
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    // Tiptap-markdown serializes hard line breaks (<br>) as a trailing "\"
    const trimmed = rawLine.replace(/\\$/, "").trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-*]\s+/, "");
      listItems.push(
        `<li style="margin: 4px 0; line-height: 1.6;">${formatInlineMarkdownToHtml(content)}</li>`,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const content = trimmed.replace(/^\d+\.\s+/, "");
      listItems.push(
        `<li style="margin: 4px 0; line-height: 1.6;">${formatInlineMarkdownToHtml(content)}</li>`,
      );
      continue;
    }

    flushList();

    if (/^###\s+/.test(trimmed)) {
      const content = trimmed.replace(/^###\s+/, "");
      blocks.push(
        `<h4 style="margin: 14px 0 6px 0; font-size: 15px; font-weight: 700; color: #1c1917;">${formatInlineMarkdownToHtml(content)}</h4>`,
      );
    } else if (/^##\s+/.test(trimmed)) {
      const content = trimmed.replace(/^##\s+/, "");
      blocks.push(
        `<h3 style="margin: 16px 0 8px 0; font-size: 16px; font-weight: 700; color: #1c1917;">${formatInlineMarkdownToHtml(content)}</h3>`,
      );
    } else {
      blocks.push(
        `<p style="margin: 0 0 10px 0; font-size: 15px; line-height: 1.65; color: #292524;">${formatInlineMarkdownToHtml(trimmed)}</p>`,
      );
    }
  }

  flushList();
  return blocks.join("");
};

const resolveQueryAttachmentDisplay = (
  att: QueryAttachment,
  portalBase: string,
): { typeLabel: string; displayName: string; href: string } => {
  switch (att.type) {
    case "image":
      return {
        typeLabel: "Attached Image",
        displayName: att.name,
        href: resolveAbsoluteUrl(att.uri),
      };
    case "pdf":
      return {
        typeLabel: "Attached PDF",
        displayName: att.name,
        href: resolveAbsoluteUrl(att.uri),
      };
    case "link":
      return {
        typeLabel: "Shared Link",
        displayName: att.title || att.uri,
        href: resolveAbsoluteUrl(att.uri),
      };
    case "recording":
      return {
        typeLabel: "Lecture",
        displayName: att.name,
        href: att.category_path
          ? resolveAbsoluteUrl(`${categoryPath(att.category_path)}?q=${att.id}`)
          : portalBase,
      };
    case "category":
      return {
        typeLabel: "Category",
        displayName: att.name,
        href: att.url_path
          ? resolveAbsoluteUrl(categoryPath(att.url_path))
          : portalBase,
      };
    case "material":
      return {
        typeLabel: "Study Material",
        displayName: att.name,
        href: att.uri
          ? resolveAbsoluteUrl(att.uri)
          : att.category_path
            ? resolveAbsoluteUrl(categoryPath(att.category_path))
            : portalBase,
      };
  }
};

/**
 * 4. Send responsive email to user when an admin replies to a Support Ticket
 */
export async function sendQueryReplyEmail(details: {
  recipientEmail: string;
  recipientName?: string | null;
  queryId: string;
  subject: string;
  replyMessage: string;
  attachments?: QueryAttachment[];
  status?: string;
}): Promise<{ sent: boolean; error?: string }> {
  try {
    const portalBase = SITE_URL.replace(/\/$/, "");
    const portalQueriesUrl = `${portalBase}/queries`;
    const shortId = details.queryId.slice(0, 8);
    const statusLabel = (details.status || "in_progress")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    const replyHtml = markdownToEmailHtml(details.replyMessage);

    const attachmentRows = (details.attachments || [])
      .map((att) => {
        const { typeLabel, displayName, href } = resolveQueryAttachmentDisplay(
          att,
          portalBase,
        );

        return `
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f5f5f4;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align: middle;">
                    <span style="display: inline-block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #9a3412; background-color: #ffedd5; padding: 2px 7px; border-radius: 4px; margin-bottom: 4px;">
                      ${escapeHtml(typeLabel)}
                    </span>
                    <div style="font-size: 14px; font-weight: 600; color: #1c1917; word-break: break-word;">
                      <a href="${escapeHtml(href)}" style="color: #c2410c; text-decoration: none;">
                        ${escapeHtml(displayName || href)} &rarr;
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        `;
      })
      .join("");

    const attachmentsSection = attachmentRows
      ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fffaf5; border: 1px solid #fed7aa; border-radius: 10px; margin-top: 18px;">
          <tr>
            <td style="padding: 14px 16px;">
              <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #9a3412;">
                Attachments &amp; Links
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${attachmentRows}
              </table>
            </td>
          </tr>
        </table>
      `
      : "";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reply to Your Support Ticket</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; border-radius: 12px !important; }
      .email-pad { padding: 20px 16px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #fdf8f3; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1c1917; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdf8f3; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; border: 1px solid #f0e4d7; overflow: hidden; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.06);">
          
          <!-- Header -->
          <tr>
            <td class="email-pad" style="padding: 28px 28px 20px; background: linear-gradient(135deg, #fff7ed 0%, #ffffff 100%); border-bottom: 1px solid #fed7aa;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <span style="display: inline-block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.7px; color: #c2410c; background-color: #ffedd5; padding: 3px 9px; border-radius: 999px;">
                      Support Ticket #${escapeHtml(shortId)} &bull; ${escapeHtml(statusLabel)}
                    </span>
                    <h1 style="margin: 12px 0 4px 0; font-size: 20px; font-weight: 800; color: #1c1917; line-height: 1.3;">
                      ${escapeHtml(details.subject)}
                    </h1>
                    <p style="margin: 0; font-size: 13px; color: #78716c;">
                      HG Radheshyam Das Vani &bull; Support Desk
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td class="email-pad" style="padding: 26px 28px;">
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #1c1917;">
                Hare Krishna <strong>${escapeHtml(details.recipientName || "Devotee")}</strong>,
              </p>
              <p style="margin: 0 0 18px 0; font-size: 14px; line-height: 1.6; color: #57534e;">
                Please accept our humble obeisances. Our support team has responded to your query:
              </p>

              <!-- Reply Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fafaf9; border: 1px solid #e7e5e4; border-left: 4px solid #ea580c; border-radius: 10px;">
                <tr>
                  <td style="padding: 18px 18px 10px 18px;">
                    ${replyHtml || '<p style="margin: 0 0 10px 0; font-size: 14px; color: #57534e;">Please see the attached resources below.</p>'}
                  </td>
                </tr>
              </table>

              ${attachmentsSection}

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 24px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(portalQueriesUrl)}" class="cta-btn" style="display: inline-block; background-color: #ea580c; color: #ffffff; padding: 13px 26px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 14px;">
                      View Full Thread on Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="email-pad" style="padding: 20px 28px; background-color: #faf5ee; border-top: 1px solid #f3e8dc; text-align: center; font-size: 12px; color: #78716c; line-height: 1.6;">
              <span style="display: block; color: #57534e; font-weight: 600;">
                Radheshyam Das Vani Support (No-Reply)
              </span>
              <span style="display: block; margin-top: 4px; font-size: 11px; color: #a8a29e;">
                This is an automated notification from manager@voicepune.com. For best tracking, please reply on the portal at
                <a href="${escapeHtml(portalQueriesUrl)}" style="color: #c2410c; text-decoration: underline;">radheshyamdas.com/queries</a>.
              </span>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    await deliverEmail({
      from: '"Radheshyam Das Vani (No-Reply)" <manager@voicepune.com>',
      replyTo: "manager@voicepune.com",
      to: details.recipientEmail,
      subject: `Re: [Ticket #${shortId}] ${details.subject}`,
      html,
    });

    return { sent: true };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Unknown email error";
    console.error("[EmailService] Failed to send query reply email:", err);
    return { sent: false, error: errMsg };
  }
}
