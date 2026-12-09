"use client";

import { BookOpenCheck, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  QUICK_ANSWER_TEMPLATES,
  type QuickAnswerTemplate,
} from "./query-constants";

interface QuickAnswersPickerProps {
  onSelect: (template: QuickAnswerTemplate) => void;
  disabled?: boolean;
}

/**
 * Searchable popover allowing admins to insert pre-written FAQ / standard answers
 * into the reply editor and customize them before sending.
 */
export const QuickAnswersPicker = ({
  onSelect,
  disabled = false,
}: QuickAnswersPickerProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return QUICK_ANSWER_TEMPLATES;
    return QUICK_ANSWER_TEMPLATES.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q),
    );
  }, [search]);

  const handleChoose = (template: QuickAnswerTemplate) => {
    onSelect(template);
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer font-semibold"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Quick Answers</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 sm:w-96 p-0" sideOffset={6}>
        <div className="p-2.5 border-b border-border flex items-center gap-2">
          <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quick answers (e.g. Brahmachari, PPT)..."
            className="h-7 text-xs border-0 bg-transparent px-0 focus-visible:ring-0"
          />
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
          {filteredTemplates.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No matching quick answers found.
            </div>
          ) : (
            filteredTemplates.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => handleChoose(template)}
                className="w-full text-left p-2.5 rounded-md hover:bg-muted/70 transition-colors flex flex-col gap-1 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <BookOpenCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="line-clamp-1">{template.title}</span>
                  </span>
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-1.5 py-0 shrink-0"
                  >
                    {template.category}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2 pl-5">
                  {template.preview}
                </p>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
