"use client";

import { CheckCircle2, HelpCircle, PlayCircle, Sparkles } from "lucide-react";
import { extractYouTubeId, type LmsCourse, type LmsModule } from "@/lib/lms-types";

export interface SpecialPageBlock {
  id: string;
  type:
    | "hero"
    | "text"
    | "two_column"
    | "video"
    | "image"
    | "features"
    | "stats"
    | "testimonials"
    | "cta"
    | "curriculum"
    | "enroll_card"
    | "faq"
    | "divider";
  props: {
    badge?: string;
    heading?: string;
    subheading?: string;
    body?: string;
    buttonText?: string;
    url?: string;
    bgColor?: string;
    textColor?: string;
    items?: { title: string; subtitle: string }[];
  };
}

export const LmsSpecialPageRenderer = ({
  blocks,
  course,
  modules,
  onEnrollClick,
}: {
  blocks: SpecialPageBlock[];
  course: LmsCourse;
  modules?: LmsModule[];
  onEnrollClick?: () => void;
}) => {
  return (
    <div className="space-y-6">
      {blocks.map((block) => {
        const p = block.props || {};

        if (block.type === "hero") {
          return (
            <div
              key={block.id}
              className="rounded-2xl p-8 text-white shadow-lg sm:p-12"
              style={{
                background: p.bgColor || "linear-gradient(135deg, #1A1B4B 0%, #2D1B69 100%)",
                color: p.textColor || "#FFFFFF",
              }}
            >
              {p.badge && (
                <span className="mb-3 inline-block rounded-full bg-[#FF9F1C]/20 px-3.5 py-1 text-xs font-bold text-[#FF9F1C]">
                  {p.badge}
                </span>
              )}
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {p.heading || course.title}
              </h2>
              {p.subheading && (
                <p className="mt-3 max-w-2xl text-base text-white/85">{p.subheading}</p>
              )}
              {p.buttonText && (
                <button
                  type="button"
                  onClick={onEnrollClick}
                  className="lms-btn-gold mt-6"
                >
                  {p.buttonText}
                </button>
              )}
            </div>
          );
        }

        if (block.type === "video") {
          const ytId = extractYouTubeId(p.url);
          return (
            <div key={block.id} className="lms-card overflow-hidden p-5">
              {p.heading && (
                <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-[#1A1B4B]">
                  <PlayCircle className="h-5 w-5 text-[#FF9F1C]" /> {p.heading}
                </h3>
              )}
              {ytId ? (
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                    className="h-full w-full"
                    allowFullScreen
                    title={p.heading || "Video"}
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-[#F3F4F6] py-10 text-center text-sm text-[#6B7280]">
                  Paste a valid YouTube URL in properties to preview video
                </div>
              )}
            </div>
          );
        }

        if (block.type === "image") {
          return (
            <div key={block.id} className="lms-card overflow-hidden p-4">
              {p.url ? (
                <img
                  src={p.url}
                  alt={p.heading || "Banner"}
                  className="max-h-[420px] w-full rounded-xl object-cover"
                />
              ) : (
                <div className="rounded-xl bg-[#F3F4F6] py-12 text-center text-sm text-[#6B7280]">
                  Add an Image URL in properties
                </div>
              )}
            </div>
          );
        }

        if (block.type === "features" || block.type === "stats" || block.type === "testimonials") {
          const items = Array.isArray(p.items) ? p.items : [];
          return (
            <div key={block.id} className="lms-card p-6">
              {p.heading && (
                <h3 className="mb-4 flex items-center gap-2 text-xl font-bold text-[#1A1B4B]">
                  <Sparkles className="h-5 w-5 text-[#FF9F1C]" /> {p.heading}
                </h3>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4"
                  >
                    <div className="font-bold text-[#1A1B4B]">{item.title}</div>
                    <p className="mt-1 text-xs text-[#6B7280]">{item.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === "faq") {
          const items = Array.isArray(p.items) ? p.items : [];
          return (
            <div key={block.id} className="lms-card p-6">
              <h3 className="mb-4 flex items-center gap-2 text-xl font-bold text-[#1A1B4B]">
                <HelpCircle className="h-5 w-5 text-[#FF9F1C]" />{" "}
                {p.heading || "Frequently Asked Questions"}
              </h3>
              <div className="space-y-3">
                {items.map((item, i) => (
                  <div key={i} className="rounded-xl border border-[#E5E7EB] p-4">
                    <div className="font-semibold text-[#1A1B4B]">{item.title}</div>
                    <p className="mt-1 text-sm text-[#6B7280]">{item.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === "curriculum" && modules) {
          return (
            <div key={block.id} className="lms-card p-6">
              <h3 className="mb-4 text-xl font-bold text-[#1A1B4B]">
                {p.heading || "Course Curriculum"}
              </h3>
              <div className="space-y-2.5">
                {modules.map((m) => (
                  <div key={m.id} className="rounded-xl border border-[#E5E7EB] p-3.5">
                    <div className="font-bold text-[#1A1B4B]">
                      {m.title} ({m.lessons.length} lessons)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.type === "enroll_card" || block.type === "cta") {
          return (
            <div
              key={block.id}
              className="rounded-2xl bg-gradient-to-r from-[#1A1B4B] to-[#2D1B69] p-8 text-center text-white"
            >
              <h3 className="text-2xl font-extrabold text-white">
                {p.heading || course.title}
              </h3>
              {p.subheading && (
                <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">{p.subheading}</p>
              )}
              <button type="button" onClick={onEnrollClick} className="lms-btn-gold mt-5">
                {p.buttonText || (course.price === 0 ? "Enroll for Free" : `Enroll for ₹${course.price}`)}
              </button>
            </div>
          );
        }

        if (block.type === "divider") {
          return <hr key={block.id} className="border-[#E5E7EB]" />;
        }

        if (block.type === "two_column") {
          return (
            <div key={block.id} className="lms-card grid gap-6 p-6 sm:grid-cols-2">
              <div>
                <h3 className="text-lg font-bold text-[#1A1B4B]">{p.heading}</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-[#6B7280]">{p.body}</p>
              </div>
              <div className="flex flex-col justify-center rounded-xl bg-[#F9FAFB] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1A1B4B]">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" /> {p.subheading || "Key Benefit"}
                </div>
              </div>
            </div>
          );
        }

        return (
          <div key={block.id} className="lms-card p-6">
            {p.heading && <h3 className="text-xl font-bold text-[#1A1B4B]">{p.heading}</h3>}
            {p.body && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#6B7280]">
                {p.body}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};
