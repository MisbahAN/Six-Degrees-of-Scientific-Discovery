import { describe, expect, it } from "vitest";
import commons from "./fixtures/commons-einstein.json";
import claims from "./fixtures/wikidata-claims.json";
import { pickFile, toPortrait } from "./portraits";

const einsteinPage = Object.values(commons.query.pages)[0] as Parameters<typeof toPortrait>[0];

describe("portraits", () => {
  it("prefers the image marked preferred", () => {
    expect(pickFile(claims.entities.Q937.claims.P18)).toBe("Albert Einstein Head cleaned.jpg");
    expect(pickFile(claims.entities.Q37160.claims.P18)).toBe("David Hume Ramsay.jpg");
    expect(pickFile(undefined)).toBeUndefined();
  });

  it("accepts a clear licence and strips markup from the credit", () => {
    const p = toPortrait(einsteinPage);
    expect(p?.licence).toBe("Public domain");
    expect(p?.credit).toBe("Oren Jack Turner");
  });

  it("refuses unclear, non-commercial and non-free images", () => {
    const withLicence = (name: string, nonFree?: string) => {
      const page = structuredClone(einsteinPage);
      const meta = page.imageinfo?.[0]?.extmetadata;
      if (meta) {
        meta.LicenseShortName = { value: name };
        if (nonFree) meta.NonFree = { value: nonFree };
      }
      return toPortrait(page);
    };
    expect(withLicence("CC BY-SA 4.0")).not.toBeNull();
    expect(withLicence("CC BY-NC 2.0")).toBeNull();
    expect(withLicence("Fair use")).toBeNull();
    expect(withLicence("")).toBeNull();
    expect(withLicence("Public domain", "true")).toBeNull();
  });
});
