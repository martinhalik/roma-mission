import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { LOCALES } from "../lib/i18n/locales";
import { ROUTE_SLUGS } from "../lib/i18n/routes";

/** Where an address leads by the rewrites: the first one that fits, as Next takes them. */
async function leadsTo(path: string): Promise<string | null> {
  const rules = await nextConfig.rewrites!();
  if (!Array.isArray(rules)) throw new Error("the rewrites are a list");
  for (const { source, destination } of rules) {
    const names: string[] = [];
    const pattern = source.replace(/\/:(\w+)(\*|\(([^)]*)\))?/g, (_, name: string, more?: string, only?: string) => {
      names.push(name);
      return more === "*" ? "(?:/(.*))?" : `/(${only ?? "[^/]+"})`;
    });
    const found = new RegExp(`^${pattern}$`).exec(path);
    if (found) return names.reduce((to, name, at) => to.replace(new RegExp(`:${name}\\*?`), found[at + 1] ?? ""), destination);
  }
  return null;
}

describe("pages KRM Hub makes", () => {
  it("gives a friend the photo and a giver the page where they change the words", async () => {
    expect(await leadsTo("/en/children/1")).toBe("https://hub.krm.sk/api/share/roma/en/seen/1");
    expect(await leadsTo("/sk/children/5/whatsapp")).toBe("https://hub.krm.sk/api/share/roma/sk/seen/5/whatsapp");
    expect(await leadsTo("/cs/send/2/facebook")).toBe("https://hub.krm.sk/api/share/roma/cs/send/2/facebook");
    expect(await leadsTo("/my-page/abc")).toBe("https://hub.krm.sk/api/donor/abc");
  });

  it("mails a monthly giver the way to their page, in Slovak, Czech or English", async () => {
    expect(await leadsTo("/cs/my-page")).toBe("https://hub.krm.sk/api/donor?site=roma&language=cs");
    expect(await leadsTo("/de/my-page")).toBe("https://hub.krm.sk/api/donor?site=roma&language=en");
    for (const { code } of LOCALES) expect(await leadsTo(`/${code}/my-page`)).toContain("/api/donor?site=roma&language=");
  });

  it("takes no address of the site's own pages", async () => {
    for (const { code } of LOCALES) for (const slug of Object.values(ROUTE_SLUGS[code])) if (slug) expect(await leadsTo(`/${code}/${slug}`)).toBeNull();
  });
});
