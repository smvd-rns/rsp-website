import { describe, expect, it } from "vitest";
import { createEmptyForm, useRecordingForm } from "./use-recording-form";

    describe("useRecordingForm and form helpers", () => {
      it("exports useRecordingForm as a function", () => {
        expect(typeof useRecordingForm).toBe("function");
      });

        it("createEmptyForm returns default empty state with today date", () => {
          const form = createEmptyForm();
          expect(form.name).toBe("");
          expect(form.selectedParentId).toBeNull();
          expect(form.selectedSpeakers).toEqual([]);
          expect(form.selectedLanguages).toEqual([]);
          expect(form.selectedVenue).toBe("");
          expect(form.selectedEvent).toBe("");
          expect(form.selectedType).toBe("");
          expect(form.audios).toEqual([]);
          expect(form.materials).toEqual([]);
          expect(typeof form.recordedAt).toBe("string");
          expect(form.recordedAt.length).toBeGreaterThan(0);
          expect(form.youtubeUrl).toBe("");
        });
      });
