const PROVIDERS = [
  { name: "linkvertise", domains: ["linkvertise.com", "linkvertise.net"] },
  { name: "lootlinks", domains: ["lootlinks.co", "loot-link.com", "lootlinks.com"] },
  { name: "work.ink", domains: ["work.ink"] },
  { name: "link-target", domains: ["link-target.net"] },
  { name: "boostylink", domains: ["boostylink.com"] }
];

export function detectProvider(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
  for (const provider of PROVIDERS) {
    if (provider.domains.some(domain => host === domain || host.endsWith("." + domain))) return provider.name;
  }
  return "unknown";
}

export const knownProviders = PROVIDERS.map(({ name }) => name);
