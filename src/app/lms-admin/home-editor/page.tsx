"use client";

import { Home, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function LmsAdminHomeEditorPage() {
  const [heroTag, setHeroTag] = useState("Radheshyam Das Learning Academy");
  const [heroTitle, setHeroTitle] = useState("Spiritual Courses & Study Programs");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [announcementText, setAnnouncementText] = useState("");

  useEffect(() => {
    fetch("/api/lms/home-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.config) return;
        setHeroTag(d.config.heroTag ?? "");
        setHeroTitle(d.config.heroTitle ?? "");
        setHeroSubtitle(d.config.heroSubtitle ?? "");
        setAnnouncementText(d.config.announcementText ?? "");
      });
  }, []);

  const handleSave = async () => {
    const res = await fetch("/api/lms/home-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        config: { heroTag, heroTitle, heroSubtitle, announcementText },
      }),
    });
    if (res.ok) toast.success("Courses Home settings saved!");
    else toast.error("Failed to save");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-[22px] font-extrabold text-[#1A1B4B]">
          <Home className="h-5 w-5 text-[#FF9F1C]" /> Home Editor
        </h1>
        <p className="mt-0.5 text-[13px] text-[#6B7280]">
          Customize the hero banner and announcement shown on /courses.
        </p>
      </div>

      <div className="lms-card space-y-4 p-6">
        <div>
          <Label>Top Tagline</Label>
          <Input value={heroTag} onChange={(e) => setHeroTag(e.target.value)} />
        </div>
        <div>
          <Label>Hero Title</Label>
          <Input value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} />
        </div>
        <div>
          <Label>Hero Subtitle</Label>
          <Textarea value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} rows={2} />
        </div>
        <div>
          <Label>Announcement Banner (optional)</Label>
          <Input
            placeholder="e.g. New Bhagavad Gita batch starting this Sunday!"
            value={announcementText}
            onChange={(e) => setAnnouncementText(e.target.value)}
          />
        </div>
        <button type="button" onClick={handleSave} className="lms-btn-gold">
          <Save className="h-4 w-4" /> Save Home Config
        </button>
      </div>
    </div>
  );
}
