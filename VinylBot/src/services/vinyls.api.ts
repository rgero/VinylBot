import { AddStatus } from "../interfaces/AddStatus.js";
import { ItemCount } from "../interfaces/ItemCount.js";
import { UUID } from "node:crypto";
import { Vinyl } from "../interfaces/Vinyl.js";
import { VinylSearchQuery } from "../interfaces/VinylSearchQuery.js";
import { filterVinylsByTags } from "../utils/tagFilters.js";
import { sortItems } from "../utils/sortItems.js";
import supabase from "./supabase.js";

type VinylRow = Omit<Vinyl, 'purchaseNumber' | 'purchaseDate' | 'purchasedBy' | 'likedBy' | 'imageUrl' | 'doubleLP' | 'playCount' | 'playSpeed'> & {
  purchase_number?: number;
  purchase_date: string;
  purchased_by?: string[];
  liked_by?: string[];
  image_url: string;
  double_lp: boolean;
  play_count?: number;
  purchase_location?: string | number | null;
  playlogs?: { count?: number }[];
  play_speed?: number;
};

const VINYL_SELECT = "*, playlogs(count)";
const VINYL_WITH_LOCATION_SELECT = `${VINYL_SELECT}, purchaseLocation:locations (name)`;
const COMPLETE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const toVinyl = (row: VinylRow): Vinyl => {
  const {
    purchase_number, purchase_date, purchased_by, liked_by, image_url, double_lp, play_count, purchase_location, playlogs, play_speed, ...vinyl
  } = row;

  return {
    ...vinyl,
    purchaseDate: purchase_date,
    imageUrl: image_url,
    doubleLP: double_lp,
    ...('purchase_number' in row ? { purchaseNumber: purchase_number } : {}),
    ...('purchased_by' in row ? { purchasedBy: purchased_by } : {}),
    ...('liked_by' in row ? { likedBy: liked_by } : {}),
    ...('play_count' in row ? { playCount: play_count } : {}),
    ...('play_speed' in row ? { playSpeed: play_speed } : {})
  };
};

const toVinylInsert = (vinyl: Omit<Vinyl, 'id'>) => ({
  artist: vinyl.artist,
  album: vinyl.album,
  owners: vinyl.owners,
  purchase_date: vinyl.purchaseDate,
  image_url: vinyl.imageUrl,
  double_lp: vinyl.doubleLP,
  ...(vinyl.purchaseNumber !== undefined ? { purchase_number: vinyl.purchaseNumber } : {}),
  ...(vinyl.purchasedBy !== undefined ? { purchased_by: vinyl.purchasedBy } : {}),
  ...(vinyl.likedBy !== undefined ? { liked_by: vinyl.likedBy } : {}),
  ...(vinyl.color !== undefined ? { color: vinyl.color } : {}),
  ...(vinyl.price !== undefined ? { price: vinyl.price } : {}),
  ...(vinyl.length !== undefined ? { length: vinyl.length } : {}),
  ...(vinyl.notes !== undefined ? { notes: vinyl.notes } : {}),
  ...(vinyl.tags !== undefined ? { tags: vinyl.tags } : {}),
  ...(vinyl.releaseDate && COMPLETE_DATE_PATTERN.test(vinyl.releaseDate) ? { release_date: vinyl.releaseDate } : {}),
  ...(vinyl.playSpeed !== undefined ? { play_speed: vinyl.playSpeed } : { play_speed: 33 }),
});

const hydrateVinyls = (rows: VinylRow[]): Vinyl[] => rows.map(({ playlogs, ...vinyl }) => ({
  ...toVinyl(vinyl),
  playCount: playlogs?.[0]?.count ?? 0,
}));

const countItemsByKey = (items: { key: string }[]): ItemCount[] => {
  const counts = items.reduce<Record<string, number>>((result, item) => {
    result[item.key] = (result[item.key] ?? 0) + 1;
    return result;
  }, {});

  return Object.entries(counts)
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count);
};

const normalizeSearchText = (value: string): string => value.toLowerCase().replace(/[^a-zA-Z0-9 ]/g, "");

const matchesVinylSearch = (vinyl: Vinyl, search: string): boolean => {
  const normalizedSearch = normalizeSearchText(search);
  const artist = normalizeSearchText(vinyl.artist);
  const album = normalizeSearchText(vinyl.album);
  const tags = vinyl.tags?.some((tag) => normalizeSearchText(tag).includes(normalizedSearch));

  return artist.includes(normalizedSearch) || album.includes(normalizedSearch) || Boolean(tags);
};

/**
 * Vinyl fetchers
*/
export const getVinyls = async (): Promise<Vinyl[]> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select(VINYL_SELECT)
    .order("artist", { ascending: true });

  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

export const getVinylsBySearchQuery = async (searchQuery: VinylSearchQuery): Promise<Vinyl[]> => {
  let dbQuery = supabase.from("vinyls").select(VINYL_WITH_LOCATION_SELECT);

  if (searchQuery.owners?.length) {
    dbQuery = dbQuery.contains("owners", searchQuery.owners);
  }

  if (searchQuery.search) {
    dbQuery = dbQuery.or(
      `artist.wfts.${searchQuery.search},album.wfts.${searchQuery.search}`,
    );
  }

  if (searchQuery.tags?.length) {
    dbQuery = dbQuery.overlaps("tags", searchQuery.tags);
  }

  const { data, error } = await dbQuery;

  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

export const getVinylsLikedByUserID = async (userId: string): Promise<Vinyl[]> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select(VINYL_SELECT)
    .contains("liked_by", [userId]);

  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

export const getVinylsByQuery = async (query: { type: string; term: string }): Promise<Vinyl[]> => {
  let dbQuery = supabase.from("vinyls").select(VINYL_SELECT);

  if (query.type === "user") {
    dbQuery = dbQuery.contains("owners", [query.term]);
  } else if (query.type === "search") {
    dbQuery = dbQuery.or(`artist.wfts.${query.term},album.wfts.${query.term}`);
  }

  const { data, error } = await dbQuery;
  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

export const getFullVinylsByQuery = async (term: string): Promise<Vinyl[]> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select(VINYL_WITH_LOCATION_SELECT)
    .or(`artist.wfts.${term},album.wfts.${term}`);

  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

export const getVinylID = async (artist: string, album: string): Promise<number | null> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select("id")
    .or(`artist.wfts.${artist},album.wfts.${album}`)
    .maybeSingle();

  if (error) throw error;
  return data ? data.id : null;
};

export const getVinylsByTags = async (tags: string[]): Promise<Vinyl[]> => {
  const normalizedTags = tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean);
  const { data, error } = await supabase
    .from("vinyls")
    .select(VINYL_SELECT)
    .overlaps("tags", normalizedTags);

  if (error) throw error;
  return hydrateVinyls((data ?? []) as VinylRow[]);
};

/**
 * Vinyl mutations
*/
export const addVinyl = async (newVinyl: Omit<Vinyl, 'id'>): Promise<AddStatus> => {
  const { error } = await supabase
    .from("vinyls")
    .insert(toVinylInsert(newVinyl))
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") return "DUPLICATE";

    console.error("Supabase Error:", error.message);
    return "ERROR";
  }

  return "ADDED";
};

export const getArtistVinylCounts = async (): Promise<ItemCount[]> => {
  const { data, error } = await supabase.from("vinyls").select("artist");

  if (error) throw error;

  return countItemsByKey((data ?? []).map(({ artist }) => ({ key: artist })));
};

export const getVinylsByPlayCount = async (): Promise<ItemCount[]> => {
  const { data, error } = await supabase.from("vinyls").select(VINYL_SELECT);
  if (error) throw error;

  return hydrateVinyls((data ?? []) as VinylRow[])
    .map(({ artist, album, playCount = 0 }) => ({ title: `${artist} - ${album}`, count: playCount }))
    .sort((a, b) => b.count - a.count);
};

export const getArtistVinylCountByUserId = async (userId: string): Promise<ItemCount[]> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select("artist")
    .contains("owners", [userId]);

  if (error) throw error;

  return countItemsByKey((data ?? []).map(({ artist }) => ({ key: artist })));
};

export const haveVinyl = async (query: { artist: string; album: string }): Promise<boolean> => {
  const { data, error } = await supabase
    .from("vinyls")
    .select("id")
    .eq("artist", query.artist)
    .eq("album", query.album)
    .maybeSingle();
  
  if (error) throw error;
  return !!data;
};

export const getUnplayedVinyls = async (userId: string, query?: string, sort?: string, tags?: string[]): Promise<Vinyl[]> => {
  const { data, error } = await supabase.rpc("get_unplayed_vinyls", { target_user_id: userId });

  if (error) {
    console.error("Error fetching vinyls:", error);
    return [];
  }

  let filteredVinyls = ((data ?? []) as VinylRow[]).map(toVinyl);

  if (query) {
    filteredVinyls = filteredVinyls.filter((vinyl) => matchesVinylSearch(vinyl, query));
  }

  if (tags?.length) {
    filteredVinyls = filterVinylsByTags(filteredVinyls, tags);
  }

  if (sort) {
    filteredVinyls = sortItems(filteredVinyls, sort) as Vinyl[];
  }

  return filteredVinyls;
};

export const getUnplayedVinylCounts = async (targetUserIds: UUID[]): Promise<ItemCount[]> => {
  const { data, error } = await supabase.rpc("get_unplayed_counts", { target_user_ids: targetUserIds });

  if (error) {
    console.error("Error fetching vinyls:", error);
    return [];
  }

  return data ?? [];
};