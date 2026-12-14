"use client";

import { ArrowLeft, Layers, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LmsCourse } from "@/lib/lms-types";

interface PackageRow {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  price: string;
  courses: { id: string; title: string }[];
}

export default function LmsAdminPackagesPage() {
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [courses, setCourses] = useState<LmsCourse[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("499");
  const [originalPrice, setOriginalPrice] = useState("800");
  const [desc, setDesc] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const load = async () => {
    const [pRes, cRes] = await Promise.all([
      fetch("/api/lms/packages?all=1"),
      fetch("/api/lms/courses?all=1"),
    ]);
    if (pRes.ok) setPackages((await pRes.json()).packages ?? []);
    if (cRes.ok) setCourses((await cRes.json()).courses ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleCourse = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    const res = await fetch("/api/lms/packages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        price: Number(price || 0),
        original_price: originalPrice ? Number(originalPrice) : null,
        description: desc,
        courseIds: selectedIds,
      }),
    });
    if (res.ok) {
      toast.success("Package created");
      setTitle("");
      setDesc("");
      setSelectedIds([]);
      setShowCreate(false);
      await load();
    } else {
      toast.error("Failed to create package");
    }
  };

  return (
    <div className="space-y-5">
      <Link href="/lms-admin" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#1e293b]">
            <Layers className="h-6 w-6 text-slate-700" /> Course Packages
          </h1>
          <p className="text-sm text-slate-500">
            Group multiple courses manually into bundles with custom pricing.
          </p>
        </div>
        <Button
          onClick={() => setShowCreate((v) => !v)}
          className="rounded-full bg-amber-500 font-semibold text-white hover:bg-amber-600"
        >
          <Plus className="mr-1.5 h-4 w-4" /> New Package
        </Button>
      </div>

      {showCreate && (
        <Card className="bg-white">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-bold text-[#1e293b]">Create New Package</CardTitle>
            <Button size="icon" variant="ghost" onClick={() => setShowCreate(false)}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Package Title *</Label>
              <Input
                placeholder="e.g. Complete Wisdom Eye Series"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Price (INR) *</Label>
                <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
              <div>
                <Label>Original Price (INR - Optional)</Label>
                <Input type="number" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Short Description</Label>
              <Textarea placeholder="Brief summary of the package..." value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} />
            </div>
            <div className="rounded-lg border border-amber-300 bg-amber-50/40 p-4">
              <div className="mb-2 text-sm font-semibold text-[#1e293b]">
                Select Courses to include in this Package:
              </div>
              {courses.length === 0 ? (
                <div className="text-xs text-slate-500">No courses available. Create a course first!</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {courses.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleCourse(c.id)}
                      />
                      {c.title}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <Button onClick={handleCreate} className="bg-amber-500 text-white hover:bg-amber-600">
              Save Package
            </Button>
          </CardContent>
        </Card>
      )}

      {packages.length === 0 ? (
        <Card className="bg-white py-16 text-center">
          <Layers className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <h2 className="text-lg font-bold text-slate-800">No Packages Created Yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Create packages to bundle multiple courses for student enrollment.
          </p>
          <Button
            onClick={() => setShowCreate(true)}
            className="mt-4 rounded-full bg-amber-500 font-semibold text-white hover:bg-amber-600"
          >
            <Plus className="mr-1.5 h-4 w-4" /> Create Your First Package
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Included Courses</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {packages.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.title}</div>
                      {p.description && <div className="text-xs text-slate-500">{p.description}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.courses.map((c) => (
                          <Badge key={c.id} variant="outline" className="text-xs">
                            {c.title}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">₹{p.price}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/lms/packages?id=${p.id}`, { method: "DELETE" });
                          setPackages((prev) => prev.filter((x) => x.id !== p.id));
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
