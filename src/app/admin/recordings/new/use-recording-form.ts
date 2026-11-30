import { useEffect, useState } from "react";
import type { AudioFile } from "@/components/admin/audio-upload";
import type { MaterialFile } from "@/components/admin/materials-upload";
import type { Category } from "@/types";

const STORAGE_KEY = "new_recording_form_session";

const today = () => new Date().toLocaleDateString("sv-SE");

export interface RecordingFormState {
  name: string;
  selectedParentId: number | null;
  selectedSpeakers: string[];
  selectedLanguages: string[];
  selectedVenue: string;
  selectedEvent: string;
  selectedType: string;
  audios: AudioFile[];
  materials: MaterialFile[];
  recordedAt: string;
  youtubeUrl: string;
}

  export const createEmptyForm = (): RecordingFormState => ({
    name: "",
    selectedParentId: null,
    selectedSpeakers: [],
    selectedLanguages: [],
    selectedVenue: "",
    selectedEvent: "",
    selectedType: "",
    audios: [],
    materials: [],
    recordedAt: today(),
    youtubeUrl: "",
  });

interface DictionariesProps {
  categories: Category[] | undefined;
  isLoadingCats: boolean;
  speakers: { id: number; name: string }[];
  languages: { id: number; name: string }[];
  contentTypes: { id: number; name: string }[];
  venues?: { id: number; name: string }[];
  events?: { id: number; name: string; short_name?: string | null }[];
  isLoadingDicts: boolean;
  preselectedPath: string | null;
}

export const useRecordingForm = ({
  categories,
  isLoadingCats,
  speakers,
  languages,
  contentTypes,
  venues,
  events,
  isLoadingDicts,
  preselectedPath,
}: DictionariesProps) => {
  const [form, setForm] = useState<RecordingFormState>(createEmptyForm);
  const [hasInitialized, setHasInitialized] = useState(false);

  // Clear any legacy session storage on mount
  useEffect(() => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setForm((prev) => {
      const next = { ...prev };
      let changed = false;

      if (next.selectedSpeakers.length === 0 && speakers.length > 0) {
        const defaultSpeaker = speakers.find((s) =>
          s.name.toLowerCase().includes("radheshyam das"),
        );
        if (defaultSpeaker) {
          next.selectedSpeakers = [String(defaultSpeaker.id)];
          changed = true;
        }
      }

      if (next.selectedLanguages.length === 0 && languages.length > 0) {
        const defaultLang = languages.find(
          (l) => l.name.toLowerCase() === "english",
        );
        if (defaultLang) {
          next.selectedLanguages = [String(defaultLang.id)];
          changed = true;
        }
      }

      if (!next.selectedType && contentTypes.length > 0) {
        const defaultType = contentTypes.find(
          (t) => t.name.toLowerCase() === "lecture",
        );
        if (defaultType) {
          next.selectedType = String(defaultType.id);
          changed = true;
        }
      }

      if (!next.selectedVenue && venues && venues.length > 0) {
        const defaultVenue = venues.find(
          (v) =>
            v.name.toLowerCase().includes("nvcc") ||
            v.name.toLowerCase().includes("pune"),
        );
        if (defaultVenue) {
          next.selectedVenue = String(defaultVenue.id);
          changed = true;
        }
      }

          if (!next.selectedParentId && preselectedPath && categories) {
            const parent = categories.find((c) => c.url_path === preselectedPath);
            if (parent) {
              next.selectedParentId = parent.id;
              changed = true;
            }
          }

          return changed ? next : prev;
        });

    if (!isLoadingCats && !isLoadingDicts && categories) {
      setHasInitialized(true);
    }
  }, [
    categories,
    isLoadingCats,
    speakers,
    languages,
    contentTypes,
    venues,
    events,
    isLoadingDicts,
    preselectedPath,
  ]);

  const updateField = <K extends keyof RecordingFormState>(
    field: K,
    value:
      | RecordingFormState[K]
      | ((prev: RecordingFormState[K]) => RecordingFormState[K]),
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: typeof value === "function" ? value(prev[field]) : value,
    }));
  };

  const updateMaterials = (
    newMaterials: MaterialFile[] | ((prev: MaterialFile[]) => MaterialFile[]),
  ) => {
    setForm((prev) => ({
      ...prev,
      materials:
        typeof newMaterials === "function"
          ? newMaterials(prev.materials)
          : newMaterials,
    }));
  };

  const resetForm = () => {
    setForm(createEmptyForm());
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const resetForNextUpload = () => {
    setForm((prev) => ({
      ...createEmptyForm(),
      selectedParentId: prev.selectedParentId,
      selectedSpeakers: prev.selectedSpeakers,
      selectedLanguages: prev.selectedLanguages,
      selectedVenue: prev.selectedVenue,
      selectedEvent: prev.selectedEvent,
      selectedType: prev.selectedType,
    }));
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return {
    form,
    setForm,
    updateField,
    updateMaterials,
    resetForm,
    resetForNextUpload,
    hasRestored: hasInitialized,
  };
};
