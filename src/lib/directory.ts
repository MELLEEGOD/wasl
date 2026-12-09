import { producers, zoneNames, zoneShortNames } from "./data";

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/['’‘]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

export function findCommunity(query: string, category = "all") {
  const words = normalize(query).split(" ").filter(Boolean);
  return producers.filter((producer) => {
    if (category !== "all" && producer.category !== category) return false;
    const zone = zoneNames[producer.zone];
    const short = zoneShortNames[producer.zone];
    const text = normalize(
      `${producer.name.en} ${producer.name.ar} ${zone.en} ${zone.ar} ${short.en} ${short.ar}`,
    );
    return words.every((word) => text.includes(word));
  });
}
