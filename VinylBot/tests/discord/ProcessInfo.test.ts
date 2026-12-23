import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import { ComponentType } from "discord.js";
import {ProcessInfo} from "../../src/discord/ProcessInfo.js"
import { getFullVinylsByQuery } from "../../src/services/vinyls.api.js";
import { getUserById } from "../../src/services/users.api.js";
import type { Message } from "discord.js";

vi.mock("../../src/services/vinyls.api.js");
vi.mock("../../src/services/users.api.js");

describe("ProcessInfo Command", () => {
  let mockMessage: Partial<Message>;
  let mockReply: Mock;
  let mockEdit: Mock;
  let mockDelete: Mock;
  let mockSelectionCollectorOn: Mock;
  let mockButtonCollectorOn: Mock;
  let mockSelectionCollectorStop: Mock;
  let mockButtonCollectorStop: Mock;
  let mockButtonCollect: ((interaction: any) => Promise<void>) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();

    mockEdit = vi.fn().mockResolvedValue({});
    mockDelete = vi.fn().mockResolvedValue({});
    mockSelectionCollectorOn = vi.fn();
    mockButtonCollectorOn = vi.fn((event, handler) => {
      if (event === "collect") mockButtonCollect = handler;
    });
    mockSelectionCollectorStop = vi.fn();
    mockButtonCollectorStop = vi.fn();

    mockReply = vi.fn().mockResolvedValue({
      edit: mockEdit,
      delete: mockDelete,
      createMessageComponentCollector: vi.fn(({ componentType }) => ({
        on: componentType === ComponentType.Button
          ? mockButtonCollectorOn
          : mockSelectionCollectorOn,
        stop: componentType === ComponentType.Button
          ? mockButtonCollectorStop
          : mockSelectionCollectorStop,
      })),
    });
    mockButtonCollect = undefined;

    mockMessage = {
      content: "!info testing",
      reply: mockReply,
      author: { id: "123" } as any,
    } as unknown as Message;
  });

  it("should reply with 'Invalid query' if no arguments are provided", async () => {
    mockMessage.content = "!info";

    await ProcessInfo(mockMessage as Message);

    expect(mockReply).toHaveBeenCalledWith(
      expect.stringContaining("Invalid query")
    );
  });

  it("should display a single vinyl result", async () => {
    const mockVinyl = {
      id: 42,
      artist: "Test Artist",
      album: "Test Album",
      owners: ["user1"],
      playSpeed: 45,
    };

    (getFullVinylsByQuery as Mock).mockResolvedValue([mockVinyl]);
    (getUserById as Mock).mockResolvedValue({ name: "User One" });

    await ProcessInfo(mockMessage as Message);

    // Loading message sent
    expect(mockReply).toHaveBeenCalled();

    // Final embed edit called
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        embeds: [
          expect.objectContaining({
            data: expect.objectContaining({
              title: expect.stringContaining("Test Artist"),
              url: "https://records.roymond.net/vinyls/42",
            }),
          }),
        ],
      })
    );

    expect(getFullVinylsByQuery).toHaveBeenCalledWith("testing");
    expect(getUserById).toHaveBeenCalledWith("user1");
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        embeds: [
          expect.objectContaining({
            data: expect.objectContaining({
              fields: expect.arrayContaining([
                expect.objectContaining({
                  name: "Speed",
                  value: "45 rpm",
                }),
              ]),
            }),
          }),
        ],
      })
    );
  });

  it("should display Unknown for a vinyl without a play speed", async () => {
    (getFullVinylsByQuery as Mock).mockResolvedValue([{
      artist: "Test Artist",
      album: "Test Album",
      owners: [],
    }]);

    await ProcessInfo(mockMessage as Message);

    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        embeds: [
          expect.objectContaining({
            data: expect.objectContaining({
              fields: expect.arrayContaining([
                expect.objectContaining({
                  name: "Speed",
                  value: "Unknown",
                }),
              ]),
            }),
          }),
        ],
      })
    );
  });

  it("should handle no results found", async () => {
    (getFullVinylsByQuery as Mock).mockResolvedValue([]);

    await ProcessInfo(mockMessage as Message);

    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining("No matching records found"),
      })
    );
  });

  it("should create a component collector if multiple results are found", async () => {
    const mockVinyls = [
      { artist: "Artist 1", album: "Album 1", owners: [] },
      { artist: "Artist 2", album: "Album 2", owners: [] },
    ];

    (getFullVinylsByQuery as Mock).mockResolvedValue(mockVinyls);

    await ProcessInfo(mockMessage as Message);

    expect(mockSelectionCollectorOn).toHaveBeenCalled();
  });

  it("cancels the album selection from the button below the dropdown", async () => {
    (getFullVinylsByQuery as Mock).mockResolvedValue([
      { artist: "Artist 1", album: "Album 1", owners: [] },
      { artist: "Artist 2", album: "Album 2", owners: [] },
    ]);

    await ProcessInfo(mockMessage as Message);

    const selectorPayload = mockReply.mock.calls[1][0];
    expect(selectorPayload.components).toHaveLength(2);
    expect(selectorPayload.components[1].components[0].toJSON()).toMatchObject({
      custom_id: "cancel_album_selection",
      label: "Cancel",
    });

    const update = vi.fn().mockResolvedValue({});
    await mockButtonCollect?.({ user: { id: "123" }, update });

    expect(update).toHaveBeenCalledWith({
      content: "Selection cancelled.",
      embeds: [],
      components: [],
    });
    expect(mockSelectionCollectorStop).toHaveBeenCalledWith("cancelled");
    expect(getUserById).not.toHaveBeenCalled();
  });
});
