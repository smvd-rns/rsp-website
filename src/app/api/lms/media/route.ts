import { Readable } from "node:stream";
import { google } from "googleapis";
import { type NextRequest, NextResponse } from "next/server";
import { getLmsUserFromRequest, hasLmsRole } from "@/lib/lms-auth";

const LMS_FOLDER_NAME = "HG RSP LMS Course Photos";
const CVMS_ROOT_FOLDER_ID =
  process.env["LMS_DRIVE_PARENT_FOLDER_ID"] || "12S0Yi5JGardDShSlkLT6dNfSFsGTQAjn";

let cachedLmsFolderId: string | null = null;

const getDriveClient = () => {
  const clientId =
    process.env["GOOGLE_CLIENT_ID"] || process.env["CLIENT_ID"];
  const clientSecret =
    process.env["GOOGLE_CLIENT_SECRET"] || process.env["CLIENT_SECRET"];
  const refreshToken =
    process.env["GOOGLE_REFRESH_TOKEN"] || process.env["REFRESH_TOKEN"];

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Google Drive credentials not configured");
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    "urn:ietf:wg:oauth:2.0:oob"
  );
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth: oauth2Client });
};

const getOrCreateLmsFolder = async (): Promise<string> => {
  if (cachedLmsFolderId) return cachedLmsFolderId;
  const drive = getDriveClient();

  const existing = await drive.files.list({
    q: `(name = '${LMS_FOLDER_NAME}' or name = 'HG RSP LMS Couse Photos') and mimeType = 'application/vnd.google-apps.folder' and '${CVMS_ROOT_FOLDER_ID}' in parents and trashed = false`,
    fields: "files(id, name)",
    spaces: "drive",
    pageSize: 1,
  });

  const foundId = existing.data.files?.[0]?.id;
  if (foundId) {
    cachedLmsFolderId = foundId;
    return foundId;
  }

  const created = await drive.files.create({
    requestBody: {
      name: LMS_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
      parents: [CVMS_ROOT_FOLDER_ID],
    },
    fields: "id",
  });

  const newId = created.data.id;
  if (!newId) {
    throw new Error("Failed to create HG RSP LMS Course Photos folder");
  }

  try {
    await drive.permissions.create({
      fileId: newId,
      requestBody: { role: "reader", type: "anyone" },
    });
  } catch {
    // Non-fatal if folder permissions inherit
  }

  cachedLmsFolderId = newId;
  return newId;
};

export const GET = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const drive = getDriveClient();
    const folderId = await getOrCreateLmsFolder();

    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,
      fields: "files(id, name, createdTime)",
      orderBy: "createdTime desc",
      pageSize: 100,
    });

    const files = (response.data.files ?? []).map((f) => ({
      id: f.id ?? "",
      file_name: f.name ?? "Course Photo",
      createdTime: f.createdTime ?? null,
      url: `https://lh3.googleusercontent.com/d/${f.id}=s1600`,
      thumbnailUrl: `https://lh3.googleusercontent.com/d/${f.id}=s400`,
    }));

    return NextResponse.json({ files, folderId, folderName: LMS_FOLDER_NAME });
  } catch (error: unknown) {
    console.error("GET /api/lms/media error:", error);
    const message = error instanceof Error ? error.message : "Failed to list LMS media";
    return NextResponse.json({ error: message, files: [] }, { status: 500 });
  }
};

export const POST = async (req: NextRequest) => {
  const user = await getLmsUserFromRequest(req);
  if (!hasLmsRole(user, "course_builder")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    const drive = getDriveClient();
    const folderId = await getOrCreateLmsFolder();

    const ext = file.name.split(".").pop()?.toLowerCase() || "webp";
    const baseName =
      file.name
        .substring(0, file.name.lastIndexOf(".") || file.name.length)
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 50) || "course_photo";
    const safeName = `${baseName}_${Date.now()}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await drive.files.create({
      requestBody: {
        name: safeName,
        parents: [folderId],
      },
      media: {
        mimeType: file.type || "image/webp",
        body: Readable.from(buffer),
      },
      fields: "id, name",
    });

    const fileId = uploaded.data.id;
    if (!fileId) {
      throw new Error("Drive upload did not return a file ID");
    }

    try {
      await drive.permissions.create({
        fileId,
        requestBody: { role: "reader", type: "anyone" },
      });
    } catch {
      // Non-fatal if inherited
    }

    const directUrl = `https://lh3.googleusercontent.com/d/${fileId}=s1600`;
    return NextResponse.json({
      success: true,
      fileId,
      file_name: uploaded.data.name || safeName,
      url: directUrl,
      thumbnailUrl: `https://lh3.googleusercontent.com/d/${fileId}=s400`,
      folderId,
    });
  } catch (error: unknown) {
    console.error("POST /api/lms/media error:", error);
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
};
