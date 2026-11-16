import { getUserByDiscordId } from "../services/users.api.js";

export const isAuthorizedDirectMessageUser = async (author: {
  id: string;
  username: string;
  globalName?: string | null;
}): Promise<boolean> => {
  return (await getUserByDiscordId(author.id)) !== null;
};
