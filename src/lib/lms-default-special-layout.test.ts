import { describe, expect, it } from "vitest";
import { buildDefaultSpecialLayout } from "./lms-default-special-layout";

describe("src/lib/lms-default-special-layout.ts", () => {
  it("builds all 9 standard sections in order with course metadata", () => {
    const layout = buildDefaultSpecialLayout({
      title: "Gita in Nutshell",
      short_description: "Core teachings of Bhagavad Gita",
      description: "Full course description",
      thumbnail_url: "https://example.com/thumb.jpg",
    });

    expect(layout.blocks.map((b) => b.type)).toEqual([
      "hero",
      "text",
      "features",
      "instructor",
      "system_hero_slides",
      "cta",
      "enroll_card",
      "system_books",
      "course_reviews",
    ]);

    const hero = layout.blocks[0];
    expect(hero.props.title).toBe("Gita in Nutshell");
    expect(hero.props.subtitle).toBe("Core teachings of Bhagavad Gita");
    expect(hero.props.rightImage).toBe("https://example.com/thumb.jpg");
    expect(hero.props.rightImageFit).toBe("contain");
    expect(hero.props.studentsCount).toBe("");
    expect(hero.props.rating).toBe("");

    const instructor = layout.blocks[3];
    expect(instructor.props.avatar).toBe(
      "https://lh3.googleusercontent.com/d/1-J7UTjmtHcWbWS0yGBPdTb8K9XD2icSU=s1600",
    );
  });
});
