"use client";

import { MessageSquare, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { LmsCourseReview } from "@/lib/lms-types";

interface CourseReviewsProps {
  slug: string;
  isEnrolled: boolean;
}

export const CourseReviews = ({ slug, isEnrolled }: CourseReviewsProps) => {
  const [reviews, setReviews] = useState<LmsCourseReview[]>([]);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [myReview, setMyReview] = useState<LmsCourseReview | null>(null);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}/reviews`);
    if (!res.ok) return;
    const data = await res.json();
    setReviews(data.reviews ?? []);
    setAvgRating(data.avgRating ?? null);
    setReviewCount(data.reviewCount ?? 0);
    setMyReview(data.myReview ?? null);
    if (data.myReview) {
      setRating(data.myReview.rating);
      setComment(data.myReview.comment ?? "");
    }
  }, [slug]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/lms/courses/${encodeURIComponent(slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit review");
        return;
      }
      setReviews(data.reviews ?? []);
      setAvgRating(data.avgRating ?? null);
      setReviewCount(data.reviewCount ?? 0);
      setMyReview(data.myReview ?? null);
      toast.success(myReview ? "Review updated!" : "Thank you for your review!");
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <Card className="lms-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageSquare className="h-5 w-5 text-[#FF9F1C]" />
          Student Ratings &amp; Reviews
        </CardTitle>
        {reviewCount > 0 && avgRating !== null ? (
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1A1B4B]">
            <div className="flex items-center gap-0.5 text-amber-500">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-4 w-4 ${s <= Math.round(avgRating) ? "fill-current" : "text-slate-300"}`}
                />
              ))}
            </div>
            <span>{avgRating.toFixed(1)}</span>
            <span className="text-xs font-normal text-slate-500">
              ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
            </span>
          </div>
        ) : (
          <span className="text-xs text-slate-500">No reviews yet</span>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {isEnrolled ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#1A1B4B]">
                {myReview ? "Update your rating & review" : "Rate this course"}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onMouseEnter={() => setHoverRating(s)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(s)}
                    className="p-0.5 transition-transform hover:scale-110"
                    aria-label={`Rate ${s} stars`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        s <= activeStars ? "fill-amber-400 text-amber-400" : "text-slate-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what you learned or how this course helped you..."
              rows={3}
              className="bg-white text-sm"
            />

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="rounded-full bg-[#1A1B4B] px-4 text-xs font-semibold text-white hover:bg-[#1A1B4B]/90"
              >
                {submitting ? "Saving..." : myReview ? "Update Review" : "Submit Review"}
              </Button>
            </div>
          </form>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-500">
            Enroll in this course to leave a star rating and comment.
          </p>
        )}

        {reviews.length > 0 && (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-slate-200/80 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1A1B4B]">
                    {rev.user_name}
                  </span>
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= rev.rating ? "fill-current" : "text-slate-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {rev.comment && (
                  <p className="mt-1.5 whitespace-pre-line text-sm text-slate-600">
                    {rev.comment}
                  </p>
                )}
                <div className="mt-1.5 text-[11px] text-slate-400">
                  {new Date(rev.updated_at).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
