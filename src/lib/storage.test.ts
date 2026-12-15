import { describe, expect, it } from "vitest";
import type { Category } from "@/types";
import {
  getAssetProxyUrl,
  getAssetUrl,
  getCategoryImageUrl,
  getSeniorVaishnavaDevoteeUrlPath,
  toDriveImageProxyUrl,
} from "./storage";

const makeCat = (
  id: number,
  url_path: string,
  path: string,
  image_url: string | null = null,
): Category =>
  ({
    id,
    name: url_path,
    url_path,
    path,
    image_url,
    img: null,
    order_ind: 0,
    parent_id: null,
  }) as unknown as Category;

describe.concurrent("storage utility suite", () => {
  it.concurrent("getAssetUrl and getAudioUrl resolve external vs internal asset URLs", () => {
    expect(getAssetUrl("https://example.com/asset.png")).toBe(
      "https://example.com/asset.png",
    );
    expect(getAssetUrl("http://example.com/asset.png")).toBe(
      "http://example.com/asset.png",
    );
    expect(getAssetUrl("assets/doc.pdf")).toContain("assets/doc.pdf");
    expect(getAssetProxyUrl("audio_sample.mp3")).toContain("audio_sample.mp3");
  });

  it.concurrent("toDriveImageProxyUrl converts Google Drive URLs to same-origin proxy", () => {
    expect(
      toDriveImageProxyUrl(
        "https://lh3.googleusercontent.com/d/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ=s1600",
        600,
      ),
    ).toBe("/api/drive-image/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ?s=600");

    expect(
      toDriveImageProxyUrl(
        "https://drive.google.com/file/d/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ/view",
      ),
    ).toBe("/api/drive-image/128dQVoVLqT7WOdsOoqyXRtjprA4H4VkQ?s=600");

    expect(toDriveImageProxyUrl("/rsp.webp")).toBe("/rsp.webp");
  });

  it.concurrent("getSeniorVaishnavaDevoteeUrlPath scopes strictly to depth >= 2 under senior-vaishnavas-vani", () => {
    expect(getSeniorVaishnavaDevoteeUrlPath("senior-vaishnavas-vani")).toBeNull();
    expect(getSeniorVaishnavaDevoteeUrlPath("bhagavad-gita.chapter-1")).toBeNull();
    expect(
      getSeniorVaishnavaDevoteeUrlPath(
        "senior-vaishnavas-vani.hh-bhakti-charu-swami-maharaj",
      ),
    ).toBe("senior-vaishnavas-vani.hh-bhakti-charu-swami-maharaj");
    expect(
      getSeniorVaishnavaDevoteeUrlPath(
        "senior-vaishnavas-vani.hh-gopal-krishna-goswami-maharaj.named-cd.sweet-nectar",
      ),
    ).toBe("senior-vaishnavas-vani.hh-gopal-krishna-goswami-maharaj");
  });

  it.concurrent("getCategoryImageUrl applies senior devotee photo to all descendant subcategories only in senior-vaishnavas-vani", () => {
    const root = makeCat(1, "senior-vaishnavas-vani", "", "https://example.com/root.webp");
    const bhaktiCharu = makeCat(
      2,
      "senior-vaishnavas-vani.hh-bhakti-charu-swami-maharaj",
      "1",
      "https://example.com/bhakti-charu.webp",
    );
    const bhaktiCharuSubNoImg = makeCat(
      3,
      "senior-vaishnavas-vani.hh-bhakti-charu-swami-maharaj.level-i",
      "1.2",
      null,
    );
    const bhaktiCharuSubOwnImg = makeCat(
      4,
      "senior-vaishnavas-vani.hh-bhakti-charu-swami-maharaj.level-ii.seminars",
      "1.2.3",
      "https://example.com/other-sub.webp",
    );
    const gopalKrishna = makeCat(
      5,
      "senior-vaishnavas-vani.hh-gopal-krishna-goswami-maharaj",
      "1",
      "https://example.com/gopal-krishna.webp",
    );
    const gopalKrishnaSub = makeCat(
      6,
      "senior-vaishnavas-vani.hh-gopal-krishna-goswami-maharaj.named-cd.sweet-nectar",
      "1.5",
      "https://example.com/sub-override.webp",
    );
    const otherRoot = makeCat(7, "bhagavad-gita", "", "https://example.com/bg.webp");
    const otherSub = makeCat(
      8,
      "bhagavad-gita.chapter-1",
      "7",
      "https://example.com/bg-ch1.webp",
    );

    const allCats = [
      root,
      bhaktiCharu,
      bhaktiCharuSubNoImg,
      bhaktiCharuSubOwnImg,
      gopalKrishna,
      gopalKrishnaSub,
      otherRoot,
      otherSub,
    ];

    expect(getCategoryImageUrl(root, "webp", allCats)).toBe("https://example.com/root.webp");
    expect(getCategoryImageUrl(bhaktiCharu, "webp", allCats)).toBe(
      "https://example.com/bhakti-charu.webp",
    );
    expect(getCategoryImageUrl(bhaktiCharuSubNoImg, "webp", allCats)).toBe(
      "https://example.com/bhakti-charu.webp",
    );
    expect(getCategoryImageUrl(bhaktiCharuSubOwnImg, "webp", allCats)).toBe(
      "https://example.com/bhakti-charu.webp",
    );
    expect(getCategoryImageUrl(gopalKrishnaSub, "webp", allCats)).toBe(
      "https://example.com/gopal-krishna.webp",
    );
    // Other categories on the website remain unaffected
    expect(getCategoryImageUrl(otherSub, "webp", allCats)).toBe(
      "https://example.com/bg-ch1.webp",
    );
  });
});
