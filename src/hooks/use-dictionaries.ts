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

  const needsServerFetch =
    idbSpeakers.length === 0 ||
    idbLanguages.length === 0 ||
    idbContentTypes.length === 0 ||
    idbVenues.length === 0 ||
    idbEvents.length === 0;

  const serverQuery = useQuery({
    queryKey: ["dictionaries", "server-fallback"],
    enabled: needsServerFetch,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const data = await getAllDictionariesAction();
      queryClient.setQueryData([STORE.SPEAKERS], data.speakers);
      queryClient.setQueryData([STORE.LANGUAGES], data.languages);
      queryClient.setQueryData([STORE.CONTENT_TYPES], data.contentTypes);
      queryClient.setQueryData([STORE.VENUES], data.venues);
      queryClient.setQueryData([STORE.EVENTS], data.events);
      try {
        const db = await getDB();
        if (db) {
          if (data.speakers.length > 0) {
            const tx = db.transaction(STORE.SPEAKERS, "readwrite");
            for (const item of data.speakers) tx.store.put(item as any);
            await tx.done;
          }
          if (data.languages.length > 0) {
            const tx = db.transaction(STORE.LANGUAGES, "readwrite");
            for (const item of data.languages) tx.store.put(item as any);
            await tx.done;
          }
          if (data.contentTypes.length > 0) {
            const tx = db.transaction(STORE.CONTENT_TYPES, "readwrite");
            for (const item of data.contentTypes) tx.store.put(item as any);
            await tx.done;
          }
          if (data.venues.length > 0) {
            const tx = db.transaction(STORE.VENUES, "readwrite");
            for (const item of data.venues) tx.store.put(item as any);
            await tx.done;
          }
          if (data.events.length > 0) {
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
      return data;
    },
  });

  const finalSpeakers =
    idbSpeakers.length > 0 ? idbSpeakers : serverQuery.data?.speakers || [];
  const finalLanguages =
    idbLanguages.length > 0 ? idbLanguages : serverQuery.data?.languages || [];
  const finalContentTypes =
    idbContentTypes.length > 0
      ? idbContentTypes
      : serverQuery.data?.contentTypes || [];
  const finalVenues =
    idbVenues.length > 0 ? idbVenues : serverQuery.data?.venues || [];
  const finalEvents =
    idbEvents.length > 0 ? idbEvents : serverQuery.data?.events || [];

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
    (needsServerFetch && serverQuery.isLoading),
  };
};
