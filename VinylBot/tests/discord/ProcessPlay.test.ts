import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { ComponentType, type Message } from "discord.js";

const {
  addPlayLogMock,
  getDropdownValueMock,
  getVinylsByQueryMock,
  parseSpotifyUrlMock,
  resolveUserMapMock,
} = vi.hoisted(() => ({
  addPlayLogMock: vi.fn(),
  getDropdownValueMock: vi.fn(),
  getVinylsByQueryMock: vi.fn(),
  parseSpotifyUrlMock: vi.fn(),
  resolveUserMapMock: vi.fn(),
}));

vi.mock("../../src/services/plays.api.js", () => ({
  addPlayLog: addPlayLogMock,
}));

vi.mock("../../src/services/vinyls.api.js", () => ({
  getVinylID: vi.fn(),
  getVinylsByQuery: getVinylsByQueryMock,
}));

vi.mock("../../src/spotify/getSpotifyData.js", () => ({
  getSpotifyData: vi.fn(),
}));

vi.mock("../../src/spotify/parseSpotifyUrl.js", () => ({
  parseSpotifyUrl: parseSpotifyUrlMock,
}));

vi.mock("../../src/utils/discordToDropdown.js", () => ({
  getDropdownValue: getDropdownValueMock,
}));

vi.mock("../../src/utils/resolveUserMap.js", () => ({
  resolveUserMap: resolveUserMapMock,
}));

import { ProcessPlay } from "../../src/discord/ProcessPlay.js";

describe("ProcessPlay album selection", () => {
  let mockReply: Mock;
  let mockSelectionCollect: ((interaction: any) => Promise<void>) | undefined;
  let mockButtonCollect: ((interaction: any) => Promise<void>) | undefined;
  let mockSelectionStop: Mock;
  let mockButtonStop: Mock;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectionCollect = undefined;
    mockButtonCollect = undefined;
    mockSelectionStop = vi.fn();
    mockButtonStop = vi.fn();

    resolveUserMapMock.mockResolvedValue(new Map([["requester", ["user-uuid"]]]));
    getDropdownValueMock.mockResolvedValue("requester");
    parseSpotifyUrlMock.mockReturnValue(null);
    getVinylsByQueryMock.mockResolvedValue([
      { id: 11, artist: "Artist 1", album: "Album 1" },
      { id: 22, artist: "Artist 2", album: "Album 2" },
    ]);

    const replyMessage = {
      edit: vi.fn().mockResolvedValue({}),
      createMessageComponentCollector: vi.fn(({ componentType }) => {
        const stop = componentType === ComponentType.Button ? mockButtonStop : mockSelectionStop;
        const on = vi.fn((event, handler) => {
          if (event === "collect" && componentType === ComponentType.Button) {
            mockButtonCollect = handler;
          } else if (event === "collect") {
            mockSelectionCollect = handler;
          }
          return replyMessage;
        });
        return { on, stop };
      }),
    };
    mockReply = vi.fn().mockResolvedValue(replyMessage);
  });

  const createMessage = () => ({
    author: { id: "discord-requester", username: "requester" },
    content: "!play album",
    mentions: { users: { filter: vi.fn(() => new Map()) } },
    reply: mockReply,
  } as unknown as Message);

  it("cancels the album selection from the button below the dropdown", async () => {
    await ProcessPlay(createMessage());

    const selectorPayload = mockReply.mock.calls[0][0];
    expect(selectorPayload.components).toHaveLength(2);
    expect(selectorPayload.components[1].components[0].toJSON()).toMatchObject({
      custom_id: "cancel_album_selection",
      label: "Cancel",
    });

    const update = vi.fn().mockResolvedValue({});
    await mockButtonCollect?.({ user: { id: "discord-requester" }, update });

    expect(update).toHaveBeenCalledWith({
      content: "Selection cancelled.",
      components: [],
    });
    expect(mockSelectionStop).toHaveBeenCalledWith("cancelled");
    expect(addPlayLogMock).not.toHaveBeenCalled();
  });

  it("still logs the selected album and stops the cancel button collector", async () => {
    await ProcessPlay(createMessage());

    const update = vi.fn().mockResolvedValue({});
    await mockSelectionCollect?.({
      user: { id: "discord-requester" },
      values: ["1"],
      update,
    });

    expect(addPlayLogMock).toHaveBeenCalledWith(expect.objectContaining({
      album_id: 22,
      artist: "Artist 2",
      album: "Album 2",
    }));
    expect(mockButtonStop).toHaveBeenCalledWith("selected");
  });
});
