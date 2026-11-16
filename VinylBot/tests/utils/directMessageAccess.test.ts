import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUserByDiscordIdMock } = vi.hoisted(() => ({
  getUserByDiscordIdMock: vi.fn(),
}));

vi.mock("../../src/services/users.api.js", () => ({
  getUserByDiscordId: getUserByDiscordIdMock,
}));

describe("isAuthorizedDirectMessageUser", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("authorizes by stable discordId when provided", async () => {
    getUserByDiscordIdMock.mockResolvedValue({ id: "anna-id", name: "Anna", discord_id: "999" });
    const { isAuthorizedDirectMessageUser } = await import("../../src/utils/directMessageAccess.js");

    await expect(
      isAuthorizedDirectMessageUser({
        id: "999",
        username: "anything",
        globalName: null,
      })
    ).resolves.toBe(true);
    expect(getUserByDiscordIdMock).toHaveBeenCalledWith("999");
  });

  it("does not authorize by username when discordId is not matched", async () => {
    getUserByDiscordIdMock.mockResolvedValue(null);
    const { isAuthorizedDirectMessageUser } = await import("../../src/utils/directMessageAccess.js");

    await expect(
      isAuthorizedDirectMessageUser({
        id: "123",
        username: "geminni",
        globalName: null,
      })
    ).resolves.toBe(false);
  });
});
