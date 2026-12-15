import { type NextRequest, NextResponse } from "next/server";
import type { Json } from "@/database.types";
import { axiomLogger, withApiLogging } from "@/lib/axiom-logger";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { getSessionFromRequest } from "@/lib/auth-server";
import type { QueryAttachment } from "@/types";
import { validateQueryAttachments } from "../query-utils";

interface QueryReplyBody {
  query_id: string;
  user_id?: string | null;
  message: string;
  attachments?: QueryAttachment[];
}

export const POST = withApiLogging(
  "/api/queries/reply",
  async (req: NextRequest) => {
    try {
      const session = await getSessionFromRequest(req);
      if (!session?.userId) {
        return NextResponse.json(
          { error: "Please sign in to reply to a query." },
          { status: 401 },
        );
      }

      const body = (await req.json()) as QueryReplyBody;
      const effectiveUserId = String(session.userId);
      const isAdmin = Number(session.role) === 1 || Number(session.role) === 8;

      if (!body.query_id || (!body.message && !body.attachments?.length)) {
        return NextResponse.json(
          {
            error: "Missing required fields (query_id, message or attachments)",
          },
          { status: 400 },
        );
      }

      const attachmentError = await validateQueryAttachments(
        body.attachments,
        effectiveUserId,
      );
      if (attachmentError) return attachmentError;

      const supabase = getSupabaseServerClient();

      if (!isAdmin) {
        const { data: parentQuery } = await supabase
          .from("user_queries")
          .select("user_id")
          .eq("id", body.query_id)
          .single();

        if (!parentQuery || String(parentQuery.user_id) !== effectiveUserId) {
          return NextResponse.json(
            { error: "Forbidden: You can only reply to your own queries." },
            { status: 403 },
          );
        }
      }

      const { data, error } = await supabase
        .from("query_replies")
        .insert({
          query_id: body.query_id,
          user_id: effectiveUserId,
          message: body.message || "",
          attachments: (body.attachments ?? []) as unknown as Json,
        })
        .select("*, users(name, email)")
        .single();

      if (error) {
        console.error("Failed to insert query reply:", error);
        axiomLogger.error("Failed to insert query reply", {
          event: "queries.reply_insert_error",
          route: "/api/queries/reply",
          error: error.message,
          query_id: body.query_id,
        });
        return NextResponse.json(
          { error: error.message || "Database insert failed" },
          { status: 500 },
        );
      }

      // Reopen parent query so user follow-up replies appear in Active tickets for admins
      await supabase
        .from("user_queries")
        .update({
          status: "open",
          updated_at: new Date().toISOString(),
        })
        .eq("id", body.query_id);

      return NextResponse.json({ success: true, data });
    } catch (err: unknown) {
      console.error("Error processing reply submit route:", err);
      throw err;
    }
  },
);
