import { describe, expect, it } from "vitest";

import { getVinylUrl } from "../../src/utils/getVinylUrl.js";

describe("getVinylUrl", () => {
  it("returns the website URL for a vinyl ID", () => {
    expect(getVinylUrl(42)).toBe("https://records.roymond.net/vinyls/42");
  });

  it("returns null when the vinyl ID is missing or invalid", () => {
    expect(getVinylUrl()).toBeNull();
    expect(getVinylUrl(0)).toBeNull();
    expect(getVinylUrl(-1)).toBeNull();
  });
});
