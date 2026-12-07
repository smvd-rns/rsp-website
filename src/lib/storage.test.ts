import { describe, expect, it } from "vitest";
import { getAssetProxyUrl, getAssetUrl, toDriveImageProxyUrl } from "./storage";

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
});
