import { SectionHeader } from "./section-header";

const row1 = [
  "1ROH4QjAKEZuR-ZIRJdL3GBfPUr2ens9_", // Community_1
  "1NuTRE0KJPdFg5T913juKRmvJWj3o9CVP", // Community_3
  "10rzItFpyPX3Fdqfwh4R1F_qE6rCHuvB1", // Community_7
  "1vTcCjm2wLeAWPup4iYnurCdVl52O0od4", // Community_9
  "1pXopyeqkbtD88m5SrQsbw2-JHGkaZlr1", // Community_11
  "1XO8mqM0u4LcEDI_LFdae6n20xvJkvid9", // Community_14
  "1qWLiNH3QUxUnjApJniamp1Mn7ttjHv_j", // Community_18
  "1eKurjbld7QJLK8Dru-b6nOylTQiQOZ0O", // Community_22
  "1STNcEhJNHdH_MB_AxRH__pLvMo6yIxnp", // Community_25
];

const row2 = [
  "1SlIfdWkXdJNR1F8hdPz3ejhMahJiRIZI", // Community_2
  "15VznFtEfVXsEzzdZj7q_O_QYq1pbG-EI", // Community_4
  "1MGD8biR5UiasYbIf08GqDz4ap3KLZ3ki", // Community_6
  "1Rgd3t9Dh3sek9Cirr4pF869qsXw5L3vo", // Community_8
  "1oYgaCUWR-IyIaNHFdFr0X_qAgK4KDFO2", // Community_12
  "1dzzud-aO2xYECe21DaIHdDRypUFCz3uK", // Community_15
  "1KTjfVMql719q5-3a9t3An_JIYLlsVaMg", // Community_19
  "19pwZpL7vHXp8AjWnoKMp6spJzFe4y1I8", // Community_20
  "1udNEoe_7xIcxueHtn1PdNScz0BglD1cn", // Community_23
];

const row3 = [
  "1lA04H8UNuPnm9O-koZYk3gNlUzuIQgFh", // Community_5
  "1gawzETtLrpAr6fV3bBQ1szUfnTJqjrgw", // Community_10
  "1TnzE1F3FalZc-ScrqVlBk-e5PofNvQ8a", // Community_13
  "1zlWP62P8O2T5wnJEmbdPO_6HPGDqfa0p", // Community_16
  "1jB3r8DCAf7IrtgpIyfcF7h2i_G8LPtK3", // Community_17
  "1uTBiaVZWRuTOLn8KiD_Ak2PiV9ffadGb", // Community_21
  "1_QciNvSWRdao3UgCvuHhnTWa8QTC2R9O", // Community_24
  "1ROH4QjAKEZuR-ZIRJdL3GBfPUr2ens9_", // Community_1
  "10rzItFpyPX3Fdqfwh4R1F_qE6rCHuvB1", // Community_7
];

interface MarqueeRowProps {
  images: string[];
  duration: string;
  reverse?: boolean;
}

const MarqueeRow = ({ images, duration, reverse = false }: MarqueeRowProps) => (
  <div className="relative w-full overflow-hidden about-marquee-mask">
    <div
      className="flex gap-4 whitespace-nowrap"
      style={{
        width: "max-content",
        animation: `marquee ${duration} linear infinite ${reverse ? "reverse" : ""}`,
      }}
    >
      {[...images, ...images].map((driveId, idx) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: infinite marquee clone
          key={idx}
          className="about-gallery-card"
        >
          <img
            src={`/api/drive-image/${driveId}?s=400`}
            alt="Community engagement"
            width={320}
            height={240}
            className="about-gallery-img"
            loading="lazy"
          />
        </div>
      ))}
    </div>
  </div>
);

export const CommunityGallery = () => {
  return (
    <section
      className="about-section-pad"
      style={{ backgroundColor: "var(--bg-stone)" }}
    >
      <div className="about-section-container">
        <SectionHeader
          subtitle="Visual Chronicles"
          title="Impact in"
          underlinedWord="Action"
          description="Moments from university auditoriums, corporate workshops, youth leadership festivals, and temple community gatherings."
        />
      </div>

      <div className="flex flex-col gap-4 overflow-hidden">
        <MarqueeRow images={row1} duration="45s" />
        <MarqueeRow images={row2} duration="55s" reverse />
        <MarqueeRow images={row3} duration="60s" />
      </div>
    </section>
  );
};
