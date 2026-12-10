import { describe, expect, it } from "vitest";
import {
  extractSearchTerms,
  scoreFaqsLexically,
  searchFaqsLocally,
  stemWord,
} from "./faq-local-search";

const SAMPLE_FAQS = [
  {
    id: 1,
    category_id: 10,
    question: "How many rounds of japa should a beginner chant daily?",
    answer:
      "Start with a steady number of rounds of Hare Krishna mahamantra chanting each morning before breakfast.",
    tags: ["japa", "chanting", "sadhana"],
  },
  {
    id: 2,
    category_id: 10,
    question: "What are the rules for Ekadashi fasting?",
    answer:
      "On Ekadashi we abstain from grains and beans and increase hearing and chanting.",
    tags: ["ekadashi", "fasting"],
  },
  {
    id: 3,
    category_id: 20,
    question: "Why did Lord Chaitanya Mahaprabhu appear in Navadvipa?",
    answer:
      "He appeared to inaugurate the sankirtana movement and teach pure love of Krishna.",
    tags: ["chaitanya", "philosophy"],
  },
  {
    id: 4,
    category_id: 20,
    question: "How should we care for Tulsi Maharani at home?",
    answer:
      "Keep Tulasi Devi in sunlight, water her daily, and offer prayers with devotion.",
    tags: ["tulsi", "worship"],
  },
];

describe("faq-local-search", () => {
  it("extracts meaningful search terms without stop words", () => {
    expect(extractSearchTerms("How should we care for Tulsi?")).toEqual([
      "care",
      "tulsi",
    ]);
  });

  it("stems common English suffixes safely", () => {
    expect(stemWord("chanting")).toBe("chant");
    expect(stemWord("prayers")).toBe("prayer");
    expect(stemWord("deities")).toBe("deity");
  });

  it("matches spiritual transliteration variants and synonyms", () => {
    const ekadasiResults = searchFaqsLocally(SAMPLE_FAQS, "ekadasi");
    expect(ekadasiResults[0]?.id).toBe(2);

    const caitanyaResults = searchFaqsLocally(SAMPLE_FAQS, "caitanya");
    expect(caitanyaResults[0]?.id).toBe(3);

    const tulasiResults = searchFaqsLocally(SAMPLE_FAQS, "tulasi");
    expect(tulasiResults[0]?.id).toBe(4);
  });

  it("handles typos via bounded fuzzy matching", () => {
    const results = searchFaqsLocally(SAMPLE_FAQS, "mahaprbu");
    expect(results.some((r) => r.id === 3)).toBe(true);
  });

  it("respects category and tag filters", () => {
    const filtered = searchFaqsLocally(SAMPLE_FAQS, "chanting", {
      categoryId: 10,
      tag: "ekadashi",
    });
    expect(filtered.map((r) => r.id)).toEqual([2]);
  });

  it("does not falsely match short tokens like 'am' against 'ambition'", () => {
    const faqs = [
      {
        id: 101,
        category_id: 1,
        question:
          "Even after a couple of years of being a devotee, I am not able to do exemplary sadhana. What should I do?",
        answer: "Keep steady in your daily rounds and association.",
        tags: ["sadhana"],
      },
      {
        id: 102,
        category_id: 1,
        question:
          "Professional ambition persists and creates confusion. What is the guidance for bhakti?",
        answer:
          "Channel material ambition into service to Krishna and gradually purify your desires.",
        tags: ["ambition", "career"],
      },
    ];
    const results = searchFaqsLocally(
      faqs,
      "how to change our material ambition",
    );
    expect(results[0]?.id).toBe(102);
    expect(results.some((r) => r.id === 101)).toBe(false);
  });

  it("matches fight/conflict with parents and devotees above unrelated parent FAQs", () => {
    const faqs = [
      {
        id: 201,
        category_id: 1,
        question:
          "How can one respectfully convince parents regarding marrying a devotee partner?",
        answer: "Speak respectfully with your parents about marriage.",
        tags: ["marriage", "parents"],
      },
      {
        id: 202,
        category_id: 1,
        question:
          "How can I cultivate the right state of mind when my parents frequently quarrel?",
        answer: "Practice patience and tolerance during family conflicts.",
        tags: ["parents", "family"],
      },
      {
        id: 203,
        category_id: 1,
        question: "How to deal with argumentative devotees?",
        answer: "Avoid unnecessary arguments and keep peaceful association.",
        tags: ["devotees"],
      },
      {
        id: 204,
        category_id: 1,
        question: "How should a devotee wake up early for mangala arati?",
        answer: "A devotee should sleep early and rise before sunrise.",
        tags: ["devotee", "sadhana"],
      },
      {
        id: 205,
        category_id: 1,
        question: "What books should a new devotee read first?",
        answer: "Every devotee should start with Bhagavad-gita As It Is.",
        tags: ["devotee", "books"],
      },
    ];
    const results = searchFaqsLocally(
      faqs,
      "i have continue fight with my parents and devotee so what should i do?",
    );
    expect([202, 203]).toContain(results[0]?.id);
  });

  it("returns normalized scores in (0, 1]", () => {
    const scores = scoreFaqsLexically(SAMPLE_FAQS, "japa rounds");
    const japaScore = scores.get(1) ?? 0;
    expect(japaScore).toBeGreaterThan(0.5);
    expect(japaScore).toBeLessThanOrEqual(1);
  });
});
