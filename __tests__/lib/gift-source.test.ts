import { describe, expect, it } from "vitest";
import { readSource, sourceMetadata } from "@/lib/gift-source";

describe("where a gift came from", () => {
  it("is the campaign named in the address, before anything else", () => {
    expect(readSource("?utm_source=youtube&utm_campaign=reportaz", "https://www.youtube.com/")).toEqual({ utm_source: "youtube", utm_medium: undefined, utm_campaign: "reportaz" });
    expect(readSource("?utm_source=newsletter&utm_medium=email&utm_campaign=vianoce", "")).toEqual({ utm_source: "newsletter", utm_medium: "email", utm_campaign: "vianoce" });
  });

  it("names an advert's campaign, never its click", () => {
    const from = readSource("?gad_source=2&gad_campaignid=24652228704&gbraid=0AAAA", "https://www.google.com/");
    expect(from).toEqual({ utm_source: "google-ads", utm_medium: "cpc", utm_campaign: "24652228704" });
    expect(readSource("?fbclid=IwAR1", "https://l.facebook.com/")).toEqual({ utm_source: "facebook", utm_medium: "social" });
  });

  it("is the site before this one, but never our own", () => {
    expect(readSource("", "https://zivotysvatych.sk/")).toEqual({ utm_source: "zivotysvatych.sk", utm_medium: "referral" });
    expect(readSource("", "https://www.krm.sk/")).toEqual({ utm_source: "krm.sk", utm_medium: "referral" });
    expect(readSource("", "https://www.romamission.eu/sk")).toBeNull();
    expect(readSource("", "")).toBeNull();
  });

  it("goes to Stripe as three short plain labels, whatever the page sent", () => {
    expect(sourceMetadata({ utm_source: "youtube", utm_medium: "", gclid: "x", campaign: "y" })).toEqual({ utm_source: "youtube" });
    expect(sourceMetadata({ utm_source: `<b>${"a".repeat(300)}` }).utm_source).toBe(`b ${"a".repeat(78)}`);
    for (const odd of [undefined, null, "text", 5, [], { utm_source: 7 }, { utm_source: "<>" }]) expect(sourceMetadata(odd)).toEqual({});
  });
});
