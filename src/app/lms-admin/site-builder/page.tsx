"use client";

import { ExternalLink, Globe, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface PageBlock {
  type: "hero" | "text" | "video" | "cta";
  heading: string;
  body: string;
}

interface SitePageRow {
  id: string;
  slug: string;
  title: string;
  meta_description: string | null;
  blocks: PageBlock[];
  is_published: boolean;
}

export default function LmsAdminSiteBuilderPage() {
  const [pages, setPages] = useState<SitePageRow[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [published, setPublished] = useState(true);

  const load = async () => {
    const res = await fetch("/api/lms/site-pages");
    if (res.ok) setPages((await res.json()).pages ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    if (!title.trim()) return;
    const blocks: PageBlock[] = [{ type: "hero", heading: heading || title, body }];
    if (videoUrl.trim()) {
      blocks.push({ type: "video", heading: "Featured Video", body: videoUrl.trim() });
    }

    const res = await fetch("/api/lms/site-pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        slug: slug || undefined,
        blocks,
        is_published: published,
      }),
    });
    if (res.ok) {
      toast.success("Page saved!");
      setTitle("");
      setSlug("");
      setHeading("");
      setBody("");
      setVideoUrl("");
      setShowCreate(false);
      await load();
    } else {
      toast.error("Failed to save page");
    }
  };

  return (
    <div className="space-y-5">
      <div className="lms-page-header flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">Site Builder</h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            {pages.length} custom page{pages.length !== 1 ? "s" : ""} · publish landing pages at /courses/page/&lt;slug&gt;
          </p>
        </div>
        <button type="button" onClick={() => setShowCreate((v) => !v)} className="lms-btn-gold">
          <Plus className="h-4 w-4" /> New Page
        </button>
      </div>

      {showCreate && (
        <div className="lms-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1A1B4B]">Create / Update Custom Page</h2>
            <button type="button" onClick={() => setShowCreate(false)} className="text-[#9CA3AF]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Page Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input placeholder="URL Slug (e.g. gita-retreat)" value={slug} onChange={(e) => setSlug(e.target.value)} />
          </div>
          <Input placeholder="Hero Heading" value={heading} onChange={(e) => setHeading(e.target.value)} />
          <Textarea placeholder="Page content / description..." value={body} onChange={(e) => setBody(e.target.value)} rows={3} />
          <Input placeholder="Optional YouTube video URL" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-[#2A2C3E]">
              <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
              Publish immediately
            </label>
            <button type="button" onClick={handleSave} className="lms-btn-gold !py-2 !px-4 !text-[13px]">
              <Save className="h-4 w-4" /> Save Page
            </button>
          </div>
        </div>
      )}

      {pages.length === 0 ? (
        <div className="lms-card py-16 text-center">
          <Globe className="mx-auto mb-3 h-12 w-12 text-[#E5E7EB]" />
          <p className="text-sm text-[#9CA3AF]">
            No custom pages created yet.{" "}
            <button type="button" onClick={() => setShowCreate(true)} className="font-semibold text-[#FF9F1C] hover:underline">
              Create your first page →
            </button>
          </p>
        </div>
      ) : (
        <div className="lms-card overflow-hidden">
          <div className="responsive-table-wrapper">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-[#F3F4F6] bg-[#F9FAFB] text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                <tr>
                  <th className="px-5 py-3">Page Title</th>
                  <th className="px-4 py-3">URL Path</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {pages.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5 font-semibold text-[#111827]">
                        <Globe className="h-4 w-4 text-[#FF9F1C]" />
                        {p.title}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#6B7280]">
                      /courses/page/{p.slug}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          p.is_published
                            ? "bg-[#DCFCE7] text-[#16A34A]"
                            : "bg-[#F3F4F6] text-[#6B7280]"
                        }`}
                      >
                        {p.is_published ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={`/lms-admin/site-builder/${p.slug}`}
                          className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[#1A1B4B] px-2.5 text-xs font-semibold text-white"
                        >
                          Edit Blocks
                        </Link>
                        <Link
                          href={`/courses/page/${p.slug}`}
                          className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[#F3F4F6] px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#E5E7EB]"
                        >
                          View <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/lms/site-pages?id=${p.id}`, { method: "DELETE" });
                            setPages((prev) => prev.filter((x) => x.id !== p.id));
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#FEE2E2] text-[#EF4444] hover:bg-[#FECACA]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
