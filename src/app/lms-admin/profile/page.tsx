"use client";

import { ExternalLink, Shield, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface MeData {
  name: string;
  email: string;
  lmsRole: string;
}

export default function LmsAdminProfilePage() {
  const [me, setMe] = useState<MeData | null>(null);

  useEffect(() => {
    fetch("/api/lms/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.user && setMe(d.user));
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-[22px] font-extrabold text-[#1A1B4B]">My LMS Profile</h1>
        <p className="text-sm text-[#6B7280]">
          Unified Radheshyam Das platform account &amp; LMS permissions.
        </p>
      </div>

      <div className="lms-card space-y-4 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FF9F1C] text-xl font-extrabold text-[#1A1B4B]">
            {(me?.name || "A").charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="text-lg font-bold text-[#1A1B4B]">{me?.name || "Admin"}</div>
            <div className="text-sm text-[#6B7280]">{me?.email}</div>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-xs font-bold capitalize text-[#4F46E5]">
              <Shield className="h-3 w-3" /> {me?.lmsRole || "admin"}
            </span>
          </div>
        </div>

        <div className="border-t border-[#F3F4F6] pt-4">
          <Link href="/profile" className="lms-btn-navy !text-xs">
            <User className="h-3.5 w-3.5" /> Edit Account &amp; Password on Main Profile
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
