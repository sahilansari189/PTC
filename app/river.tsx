import Image from "next/image";
const topics = [
  "{ AI }",
  "< Web3 />",
  "$ Open Source",
  "[ Design ]",
  "# Startups",
  "> DevOps_",
];

export default function River() {
  return (
    <figure className="sangam">
      <Image
        src="/sangam-v1.svg"
        width={640}
        height={506}
        unoptimized
        preload
        alt="Three digital rivers meeting at the Sangam beneath Prayagraj’s cable-stayed bridge at sunset"
      />
      <figcaption>
        {topics.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </figcaption>
    </figure>
  );
}
