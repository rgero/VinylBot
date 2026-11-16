import { getUserByDiscordId, getUserByName } from "../services/users.api.js";

const normalizeHandle = (value: string | null | undefined): string =>
  (value ?? "").trim().replace(/^@/, "").replace(/^\./, "").toLowerCase();

export const getDropdownValue = async (user: string, discordId?: string, globalName?: string | null): Promise<string> => {
  if (discordId) {
    const mappedUser = await getUserByDiscordId(discordId);
    if (mappedUser) {
      return mappedUser.name || "Unknown";
    }
  }

  const requestedNames = [...new Set([normalizeHandle(user), normalizeHandle(globalName)].filter(Boolean))];
  for (const requestedName of requestedNames) {
    const mappedUser = await getUserByName(requestedName);
    if (mappedUser) {
      return mappedUser.name || "Unknown";
    }
  }

  return "Unknown";
};
