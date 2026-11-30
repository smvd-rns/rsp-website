import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getAllDictionariesAction } from "@/app/actions/dictionary-actions";
import { STORE } from "@/constants";
import { getDB } from "@/lib/idb";
import { useContentTypes } from "./use-content-types";
import { useEvents } from "./use-events";
import { useLanguages } from "./use-languages";
import { useSpeakers } from "./use-speakers";
import { useVenues } from "./use-venues";

export const useDictionaries = () => {
  const queryClient = useQueryClient();
  const speakersQuery = useSpeakers();
  const languagesQuery = useLanguages();
  const contentTypesQuery = useContentTypes();
  const venuesQuery = useVenues();
  const eventsQuery = useEvents();

  const idbSpeakers = speakersQuery.data || [];
  const idbLanguages = languagesQuery.data || [];
  const idbContentTypes = contentTypesQuery.data || [];
  const idbVenues = venuesQuery.data || [];
  const idbEvents = eventsQuery.data || [];

  const serverQuery = useQuery({
    queryKey: ["dictionaries", "all"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      let data: {
        speakers: { id: number; name: string }[];
        languages: { id: number; name: string; native_name: string | null }[];
        contentTypes: { id: number; name: string }[];
        venues: { id: number; name: string }[];
        events: { id: number; name: string; short_name: string | null }[];
      };
      try {
        const res = await fetch("/api/dictionaries");
        if (res.ok) {
          data = await res.json();
        } else {
          data = await getAllDictionariesAction();
        }
      } catch {
        data = await getAllDictionariesAction();
      }

      if (data) {
        queryClient.setQueryData([STORE.SPEAKERS], data.speakers);
        queryClient.setQueryData([STORE.LANGUAGES], data.languages);
        queryClient.setQueryData([STORE.CONTENT_TYPES], data.contentTypes);
        queryClient.setQueryData([STORE.VENUES], data.venues);
        queryClient.setQueryData([STORE.EVENTS], data.events);

        try {
          const db = await getDB();
          if (db) {
            if (data.speakers?.length > 0) {
              const tx = db.transaction(STORE.SPEAKERS, "readwrite");
              for (const item of data.speakers) tx.store.put(item as any);
              await tx.done;
            }
            if (data.languages?.length > 0) {
              const tx = db.transaction(STORE.LANGUAGES, "readwrite");
              for (const item of data.languages) tx.store.put(item as any);
              await tx.done;
            }
            if (data.contentTypes?.length > 0) {
              const tx = db.transaction(STORE.CONTENT_TYPES, "readwrite");
              for (const item of data.contentTypes) tx.store.put(item as any);
              await tx.done;
            }
            if (data.venues?.length > 0) {
              const tx = db.transaction(STORE.VENUES, "readwrite");
              for (const item of data.venues) tx.store.put(item as any);
              await tx.done;
            }
            if (data.events?.length > 0) {
              const tx = db.transaction(STORE.EVENTS, "readwrite");
              for (const item of data.events) tx.store.put(item as any);
              await tx.done;
            }
          }
        } catch (e) {
          console.warn(
            "[useDictionaries] Failed to cache dictionaries to IDB:",
            e,
          );
        }
      }
      return data;
    },
  });

  const serverData = serverQuery.data;

  const finalSpeakers =
    serverData?.speakers && serverData.speakers.length > 0
      ? serverData.speakers
      : idbSpeakers;
  const finalLanguages =
    serverData?.languages && serverData.languages.length > 0
      ? serverData.languages
      : idbLanguages;
  const finalContentTypes =
    serverData?.contentTypes && serverData.contentTypes.length > 0
      ? serverData.contentTypes
      : idbContentTypes;
  const finalVenues =
    serverData?.venues && serverData.venues.length > 0
      ? serverData.venues
      : idbVenues;
  const finalEvents =
    serverData?.events && serverData.events.length > 0
      ? serverData.events
      : idbEvents;

  return {
    speakers: finalSpeakers,
    languages: finalLanguages,
    contentTypes: finalContentTypes,
    venues: finalVenues,
    events: finalEvents,
    isLoading:
      (speakersQuery.isLoading && finalSpeakers.length === 0) ||
      (languagesQuery.isLoading && finalLanguages.length === 0) ||
      (contentTypesQuery.isLoading && finalContentTypes.length === 0) ||
      (venuesQuery.isLoading && finalVenues.length === 0) ||
      (eventsQuery.isLoading && finalEvents.length === 0) ||
      (finalSpeakers.length === 0 && serverQuery.isLoading),
  };
};
