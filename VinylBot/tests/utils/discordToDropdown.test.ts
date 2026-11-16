import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUserByDiscordIdMock, getUserByNameMock } = vi.hoisted(() => ({
  getUserByDiscordIdMock: vi.fn(),
  getUserByNameMock: vi.fn(),
}));

vi.mock("../../src/services/users.api.js", () => ({
  getUserByDiscordId: getUserByDiscordIdMock,
  getUserByName: getUserByNameMock,
}));

describe("getDropdownValue", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("should return the mapped value for a known discordId", async () => {
    getUserByDiscordIdMock.mockResolvedValue({ id: "anna-id", name: "Anna" });

    const { getDropdownValue } = await import("../../src/utils/discordToDropdown.js");

    await expect(getDropdownValue("geminni", "123456")).resolves.toBe("Anna");
    expect(getUserByDiscordIdMock).toHaveBeenCalledWith("123456");
    expect(getUserByNameMock).not.toHaveBeenCalled();
  });

  it("falls back to a profile name when the Discord ID is not mapped", async () => {
    getUserByDiscordIdMock.mockResolvedValue(null);
    getUserByNameMock.mockResolvedValue({ id: "anna-id", name: "Anna" });

    const { getDropdownValue } = await import("../../src/utils/discordToDropdown.js");

    await expect(getDropdownValue("anna", "999999")).resolves.toBe("Anna");
    expect(getUserByNameMock).toHaveBeenCalledWith("anna");
  });

  it("returns Unknown when no profile matches", async () => {
    getUserByDiscordIdMock.mockResolvedValue(null);
    getUserByNameMock.mockResolvedValue(null);

    const { getDropdownValue } = await import("../../src/utils/discordToDropdown.js");

    await expect(getDropdownValue("anyUser", "123456")).resolves.toBe("Unknown");
  });
});