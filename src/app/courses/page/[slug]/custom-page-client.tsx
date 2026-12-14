"use client";

import "@/app/lms-theme.css";
import { useRouter } from "next/navigation";
import SpecialCourseLanding from "@/components/special-course-landing";

export const CustomPageClient = ({
  page,
}: {
  page: {
    id: string;
    slug: string;
    title: string;
    blocks: unknown[];
  };
}) => {
  const router = useRouter();
  return (
    <div className="lms-theme">
      <SpecialCourseLanding
        course={{
          id: page.id,
          slug: page.slug,
          title: page.title,
          blocks: page.blocks,
          custom_layout: { blocks: page.blocks },
        }}
        user={null}
        isEnrolled={false}
        enrolling={false}
        onEnroll={() => router.push("/courses")}
        coupon=""
        setCoupon={() => {}}
        couponResult={null}
        setCouponResult={() => {}}
        applyingCoupon={false}
        onApplyCoupon={() => {}}
        slug={page.slug}
      />
    </div>
  );
};
