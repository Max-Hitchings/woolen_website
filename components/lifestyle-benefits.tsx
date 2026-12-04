import Image from "next/image";

const blocks = [
  {
    image: "/images/sauna_steam.jpg",
    alt: "Steam rising in a wood-panelled sauna",
    heading: "Sauna at your own pace",
    body: "Take breaks and step out if you feel weak or unwell.",
  },
  {
    image: "/images/wool_felt.jpg",
    alt: "Close-up of wool felt texture",
    heading: "Considered, not compromised",
    body: "Felt for the body, simple detailing, and a clean outline.",
  },
];

export default function LifestyleBenefits() {
  return (
    <section className="bg-off-white px-6 pb-14 md:px-12 lg:px-20">
      <div className="md:grid md:grid-cols-2 md:gap-6 lg:gap-8 md:max-w-5xl md:mx-auto">
        {blocks.map((block) => (
          <div
            key={block.heading}
            className="mb-10 last:mb-0 md:mb-0"
          >
            <div className="relative w-full aspect-[4/5] md:aspect-[3/4]">
              <Image
                src={block.image}
                alt={block.alt}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 45vw"
              />
            </div>

            <div className="pt-4 md:pt-3">
              <h3 className="font-serif text-xl md:text-lg font-normal text-charcoal mb-1.5 md:mb-1">
                {block.heading}
              </h3>
              <p className="text-[13px] font-light text-warm-brown leading-relaxed">
                {block.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
