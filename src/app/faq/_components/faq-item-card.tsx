"use client";

import {
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Headphones,
  Heart,
  Link2,
  Share2,
} from "lucide-react";
import Markdown from "markdown-to-jsx";
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Faq, FaqAttachment } from "@/types";

interface FaqItemCardProps {
  faq: Faq & { score?: number };
  categoryName?: string;
  categoryNames?: string[];
  isExpanded: boolean;
  isLiked: boolean;
  isBookmarked: boolean;
  onToggleExpand: () => void;
  onToggleLike: () => void;
  onToggleBookmark: () => void;
  onTagClick: (tag: string) => void;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const formatSourceDate = (val: string | Date): string => {
  const str = val instanceof Date ? val.toISOString() : String(val);
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const year = iso[1];
    const monthIdx = Number(iso[2]) - 1;
    const day = iso[3];
    const monthName = SHORT_MONTHS[monthIdx];
    if (monthName) return `${monthName}/${day}/${year}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  const monthName = SHORT_MONTHS[d.getUTCMonth()];
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${monthName}/${day}/${d.getUTCFullYear()}`;
};

const attachmentIcon = (type?: FaqAttachment["type"]) => {
  switch (type) {
    case "pdf":
      return <FileText className="w-3.5 h-3.5 shrink-0" />;
    case "audio":
      return <Headphones className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <Link2 className="w-3.5 h-3.5 shrink-0" />;
  }
};

const formatAnswerMarkdown = (raw: string): string => {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    // Fix bold spans that cross newlines so Markdown renders every line bold instead of literal **
    .replace(/\*\*([\s\S]+?)\*\*/g, (_m, inner: string) =>
      inner.includes("\n")
        ? inner
            .split("\n")
            .map((line) => (line.trim() ? `**${line.trim()}**` : ""))
            .join("\n")
        : `**${inner}**`,
    )
    .replace(/([a-z0-9][.!?])(["“]?[A-Z])/g, "$1 $2")
    .replace(/([^\n])\n(?![\n\-*+>#]|\d+[.)]\s)/g, "$1\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const isSafeUrl = (url: string): boolean => {
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:")
  );
};

const AnswerLink = ({
  href,
  children,
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) => {
  if (!href || !isSafeUrl(href)) return <span {...props}>{children}</span>;
  const isExternal = href.startsWith("http://") || href.startsWith("https://");
  return (
    <a
      {...props}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/25 font-medium underline decoration-primary/60 underline-offset-2 hover:bg-primary/25 transition-colors",
        className,
      )}
    >
      <span>{children}</span>
      {isExternal && <ExternalLink className="inline w-3 h-3 shrink-0 opacity-80" />}
    </a>
  );
};

export const FaqItemCard = ({
  faq,
  categoryName,
  categoryNames,
  isExpanded,
  isLiked,
  isBookmarked,
  onToggleExpand,
  onToggleLike,
  onToggleBookmark,
  onTagClick,
}: FaqItemCardProps) => {
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const tags = Array.isArray(faq.tags) ? faq.tags : [];
  const attachments = Array.isArray(faq.attachments) ? faq.attachments : [];

  const formattedAnswer = useMemo(
    () => formatAnswerMarkdown(faq.answer),
    [faq.answer],
  );

  const handleCopyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(`${faq.question}\n\n${faq.answer}`);
      setCopied(true);
      toast.success("Question & answer copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSharing(true);
    try {
      const shareUrl = `${window.location.origin}/faq?id=${faq.id}`;
      if (navigator.share) {
        await navigator.share({
          title: faq.question,
          text: faq.question,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Link copied to clipboard");
      }
    } catch {
      // User cancelled native share
    } finally {
      setSharing(false);
    }
  };

  return (
    <Card
      className={cn(
        "transition-colors border-border/80 bg-card",
        isExpanded && "ring-1 ring-primary/30 shadow-sm",
      )}
    >
      <CardContent className="p-0">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3 hover:bg-accent/40 transition-colors rounded-t-xl cursor-pointer"
        >
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {(categoryNames && categoryNames.length > 0
                ? categoryNames
                : categoryName
                  ? [categoryName]
                  : []
              ).map((name) => (
                <Badge
                  key={name}
                  variant="secondary"
                  className="text-[11px] font-medium"
                >
                  {name}
                </Badge>
              ))}
              {faq.source_date && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Calendar className="w-3 h-3" />
                  {formatSourceDate(faq.source_date)}
                </span>
              )}
              {(faq.like_count ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Heart className="w-3 h-3" />
                  {faq.like_count}
                </span>
              )}
              {(faq.view_count ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Eye className="w-3 h-3" />
                  {faq.view_count}
                </span>
              )}
            </div>
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-md bg-primary/15 text-primary text-xs font-bold shrink-0">
                Q
              </span>
              <h3 className="text-sm sm:text-lg font-semibold text-foreground leading-snug break-words min-w-0">
                {faq.question}
              </h3>
            </div>
          </div>
          <span className="mt-1 text-muted-foreground shrink-0">
            {isExpanded ? (
              <ChevronUp className="w-5 h-5" />
            ) : (
              <ChevronDown className="w-5 h-5" />
            )}
          </span>
        </button>

        {isExpanded && (
          <div className="px-4 sm:px-6 pb-5 sm:pb-6 pt-4 border-t border-border/60 space-y-5 bg-muted/15 rounded-b-xl">
            <div className="max-w-3xl text-sm sm:text-[15px] text-foreground/90 leading-7 border-l-2 border-primary/40 pl-4">
              <Markdown
                options={{
                  wrapper: React.Fragment,
                  disableParsingRawHTML: true,
                  overrides: {
                    a: { component: AnswerLink },
                    h1: {
                      component: "h3",
                      props: {
                        className:
                          "text-base sm:text-lg font-bold text-foreground mt-5 mb-2",
                      },
                    },
                    h2: {
                      component: "h4",
                      props: {
                        className:
                          "text-sm sm:text-base font-bold text-foreground mt-4 mb-2",
                      },
                    },
                    h3: {
                      component: "h5",
                      props: {
                        className:
                          "text-sm font-semibold text-foreground mt-3 mb-1.5",
                      },
                    },
                    p: {
                      component: "p",
                      props: {
                        className: "mb-3.5 last:mb-0 leading-7",
                      },
                    },
                    ul: {
                      component: "ul",
                      props: {
                        className: "list-disc pl-5 mb-3.5 space-y-1.5",
                      },
                    },
                    ol: {
                      component: "ol",
                      props: {
                        className: "list-decimal pl-5 mb-3.5 space-y-1.5",
                      },
                    },
                    li: {
                      component: "li",
                      props: {
                        className: "leading-7",
                      },
                    },
                    blockquote: {
                      component: "blockquote",
                      props: {
                        className:
                          "border-l-2 border-primary/50 pl-4 py-1 my-3.5 italic text-muted-foreground bg-muted/40 rounded-r-lg",
                      },
                    },
                    strong: {
                      component: "strong",
                      props: {
                        className: "font-semibold text-foreground",
                      },
                    },
                  },
                }}
              >
                {formattedAnswer}
              </Markdown>
            </div>

            {attachments.length > 0 && (
              <div className="rounded-xl bg-background/80 border border-border/70 p-3.5 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Links &amp; Materials
                </p>
                <div className="flex flex-wrap gap-2">
                  {attachments
                    .filter((att) => isSafeUrl(att.url))
                    .map((att) => (
                      <a
                        key={`${att.url}-${att.title}`}
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-card border border-border hover:border-primary/50 text-primary transition-colors"
                      >
                        {attachmentIcon(att.type)}
                        <span className="truncate max-w-[240px]">
                          {att.title || att.url}
                        </span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </a>
                    ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
              <div className="flex flex-wrap items-center gap-1.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="text-xs px-2.5 py-0.5 rounded-full bg-muted hover:bg-primary/15 text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground px-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  {faq.view_count ?? 0}
                </span>

                <Button
                  type="button"
                  variant={isLiked ? "default" : "outline"}
                  size="sm"
                  onClick={onToggleLike}
                  className="h-8 gap-1.5"
                >
                  <Heart
                    className={cn("w-3.5 h-3.5", isLiked && "fill-current")}
                  />
                  <span>{faq.like_count ?? 0}</span>
                </Button>

                <Button
                  type="button"
                  variant={isBookmarked ? "default" : "outline"}
                  size="sm"
                  onClick={onToggleBookmark}
                  className="h-8 gap-1.5"
                  title={isBookmarked ? "Remove bookmark" : "Save for later"}
                >
                  <Bookmark
                    className={cn(
                      "w-3.5 h-3.5",
                      isBookmarked && "fill-current",
                    )}
                  />
                  <span className="hidden sm:inline">
                    {isBookmarked ? "Saved" : "Save"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyAnswer}
                  className="h-8 gap-1.5"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {copied ? "Copied" : "Copy"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  disabled={sharing}
                  className="h-8 gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
