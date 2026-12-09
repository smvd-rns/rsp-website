// biome-ignore-all lint/suspicious/noArrayIndexKey: ok

const logos = [
  { name: "Bank of America", id: "1s7lnH1ZBY0IaCul6A3PF6jfpE4sz9WJz" },
  { name: "Microsoft", id: "1tSLIoOV4cewyttuZRVsp4UsNOnu9OIVU" },
  { name: "Amazon", id: "14X2g17pwg68k9o6RKDRpJYZUNs_uouIz" },
  { name: "Infosys", id: "1lhdBQQ86hkgnAsSwct8VvCCPXE6gqgMq" },
  { name: "Deutsche Bank", id: "1RUCBz_EDKWMw-anr-y_Ky6ObkrgpSehH" },
  { name: "MIT", id: "1LwcDg3x76KOueEQ1oN7mx8cHzrOybV5X" },
  { name: "Harvard", id: "1BF7nbYAa_3PFiNELz_NfNr-L_JfPI5xt" },
  { name: "Stanford", id: "1tWvv-Yt9wQIaYyIVXG-2XYU4o-Mxvy5H" },
  { name: "Cornell", id: "1uGcmSn2rd6pSKqBr-74Q5Cqdg1W0zYmB" },
];

export const LogoMarquee = () => {
  return (
    <section className="flex flex-col gap-4 py-4 overflow-hidden">
      <div className="text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Delivered Keynotes & Leadership Seminars At
        </span>
      </div>

      <div className="relative w-full overflow-hidden about-marquee-mask">
        <div
          className="about-logo-marquee-track"
          style={{ animation: "marquee 35s linear infinite" }}
        >
          {[...logos, ...logos, ...logos].map((logo, idx) => (
            <div key={`logo-${idx}`} className="about-logo-marquee-item">
              <img
                src={`/api/drive-image/${logo.id}?s=400`}
                alt={logo.name}
                width={140}
                height={40}
                className="about-logo-marquee-img"
                loading="lazy"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
