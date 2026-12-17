export const meta = (title: string, description: string) => [
  { title: `${title} · Amsol Ops` },
  { name: "description", content: description },
  { property: "og:title", content: `${title} · Amsol Ops` },
  { property: "og:description", content: description },
  { property: "og:type", content: "website" },
  { name: "twitter:card", content: "summary" },
];
