export const getVinylUrl = (id?: number): string | null => {
  if (!Number.isInteger(id) || (id ?? 0) <= 0) {
    return null;
  }

  return `https://records.roymond.net/vinyls/${id}`;
};
