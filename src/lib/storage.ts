import { PARTICIPANTS } from "./constants";
import type { PreparedPhotoFile } from "./photo-upload";
import { getSupabaseClient, PHOTOS_BUCKET } from "./supabase";
import type {
  DrinkOrder,
  MoimData,
  PhotoEntry,
  PhotoMediaItem,
  Temperature,
} from "./types";

interface DbDrinkOrderRow {
  participant_id: number;
  name: string;
  drink: string | null;
  temperature: Temperature | null;
  updated_at: string | null;
}

interface DbPhotoLikeRow {
  voter_id: string;
}

interface DbPhotoRow {
  id: string;
  author_name: string;
  caption: string;
  image_url: string;
  storage_path: string;
  created_at: string;
  photo_likes?: DbPhotoLikeRow[] | null;
}

function createDefaultOrders(): DrinkOrder[] {
  return PARTICIPANTS.map((name, index) => ({
    participantId: index + 1,
    name,
    drink: null,
    temperature: null,
    updatedAt: null,
  }));
}

function parseStringList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === "string" && item.length > 0
        );
      }
    } catch {
      // fall back to single string
    }
  }
  return [raw];
}

function serializeStringList(items: string[]): string {
  if (items.length === 1) return items[0];
  return JSON.stringify(items);
}

export function sortPhotos(photos: PhotoEntry[]): PhotoEntry[] {
  return [...photos].sort((a, b) => {
    const diff = b.likedBy.length - a.likedBy.length;
    if (diff !== 0) return diff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function isMissingSchemaError(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const msg = error.message ?? "";
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    msg.includes("Could not find the table") ||
    msg.includes("does not exist")
  );
}

function mapOrderRow(row: DbDrinkOrderRow): DrinkOrder {
  return {
    participantId: row.participant_id,
    name: PARTICIPANTS[row.participant_id - 1] ?? row.name,
    drink: row.drink ?? null,
    temperature: row.temperature ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function mapPhotoRow(row: DbPhotoRow): PhotoEntry {
  const urls = parseStringList(row.image_url);
  const paths = parseStringList(row.storage_path);
  const images: PhotoMediaItem[] = urls.map((url, idx) => ({
    url,
    storagePath: paths[idx] ?? "",
  }));

  return {
    id: row.id,
    authorName: row.author_name,
    caption: row.caption,
    imageUrl: urls[0] ?? "",
    storagePath: paths[0] ?? "",
    images,
    likedBy: (row.photo_likes ?? []).map((like) => like.voter_id),
    createdAt: row.created_at,
  };
}

export async function fetchOrders(): Promise<DrinkOrder[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("drink_orders")
    .select("participant_id, name, drink, temperature, updated_at")
    .order("participant_id", { ascending: true });

  if (error) throw error;

  const rows = (data ?? []) as DbDrinkOrderRow[];
  const byId = new Map(rows.map((row) => [row.participant_id, mapOrderRow(row)]));

  if (rows.length < PARTICIPANTS.length) {
    const missingRows = PARTICIPANTS.map((name, index) => ({
      participant_id: index + 1,
      name,
      drink: null,
      temperature: null,
      updated_at: null,
    })).filter((item) => !byId.has(item.participant_id));

    if (missingRows.length > 0) {
      await supabase
        .from("drink_orders")
        .upsert(missingRows, { onConflict: "participant_id", ignoreDuplicates: true });
    }
  }

  return PARTICIPANTS.map((name, index) => {
    const participantId = index + 1;
    return (
      byId.get(participantId) ?? {
        participantId,
        name,
        drink: null,
        temperature: null,
        updatedAt: null,
      }
    );
  });
}

export async function updateOrder(
  participantId: number,
  drink: string | null,
  temperature: Temperature | null
): Promise<DrinkOrder[]> {
  const supabase = getSupabaseClient();
  const name = PARTICIPANTS[participantId - 1];
  const updatedAt = drink ? new Date().toISOString() : null;

  const { error } = await supabase.from("drink_orders").upsert(
    {
      participant_id: participantId,
      name,
      drink,
      temperature,
      updated_at: updatedAt,
    },
    { onConflict: "participant_id" }
  );

  if (error) throw error;
  return fetchOrders();
}

export async function resetAllOrders(): Promise<DrinkOrder[]> {
  const supabase = getSupabaseClient();
  const resetRows = PARTICIPANTS.map((name, index) => ({
    participant_id: index + 1,
    name,
    drink: null,
    temperature: null,
    updated_at: null,
  }));

  const { error } = await supabase
    .from("drink_orders")
    .upsert(resetRows, { onConflict: "participant_id" });

  if (error) throw error;
  return fetchOrders();
}

export async function fetchPhotos(): Promise<PhotoEntry[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("photos")
    .select("id, author_name, caption, image_url, storage_path, created_at, photo_likes(voter_id)")
    .order("created_at", { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as DbPhotoRow[];
  return sortPhotos(rows.map(mapPhotoRow));
}

export async function readMoimData(): Promise<MoimData> {
  try {
    const [orders, photos] = await Promise.all([fetchOrders(), fetchPhotos()]);
    return { orders, photos };
  } catch (error) {
    const err = error as { code?: string; message?: string };
    if (isMissingSchemaError(err)) {
      return {
        orders: createDefaultOrders(),
        photos: [],
        setupRequired: true,
        setupError:
          "Supabase 테이블(drink_orders, photos, photo_likes)이 아직 생성되지 않았습니다. supabase/schema.sql을 Supabase SQL Editor에서 실행해 주세요.",
      };
    }
    throw error;
  }
}

async function uploadFilesToBucket(
  files: PreparedPhotoFile[]
): Promise<PhotoMediaItem[]> {
  const supabase = getSupabaseClient();
  const uploaded: PhotoMediaItem[] = [];

  try {
    for (const file of files) {
      const { error: uploadError } = await supabase.storage
        .from(PHOTOS_BUCKET)
        .upload(file.storagePath, file.buffer, {
          contentType: file.contentType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from(PHOTOS_BUCKET)
        .getPublicUrl(file.storagePath);

      uploaded.push({
        url: publicUrlData.publicUrl,
        storagePath: file.storagePath,
      });
    }
    return uploaded;
  } catch (error) {
    if (uploaded.length > 0) {
      await supabase.storage
        .from(PHOTOS_BUCKET)
        .remove(uploaded.map((item) => item.storagePath))
        .catch(() => undefined);
    }
    throw error;
  }
}

export async function savePhotoRecordToSupabase(params: {
  authorName: string;
  caption: string;
  items: PhotoMediaItem[];
}): Promise<{ photo: PhotoEntry; photos: PhotoEntry[] }> {
  const supabase = getSupabaseClient();

  if (params.items.length === 0) {
    throw new Error("최소 1장 이상의 사진이 필요합니다.");
  }

  const imageUrlValue = serializeStringList(params.items.map((item) => item.url));
  const storagePathValue = serializeStringList(
    params.items.map((item) => item.storagePath)
  );

  const { data: inserted, error: insertError } = await supabase
    .from("photos")
    .insert({
      author_name: params.authorName,
      caption: params.caption,
      image_url: imageUrlValue,
      storage_path: storagePathValue,
    })
    .select("id, author_name, caption, image_url, storage_path, created_at")
    .single();

  if (insertError) {
    await supabase.storage
      .from(PHOTOS_BUCKET)
      .remove(params.items.map((item) => item.storagePath).filter(Boolean))
      .catch(() => undefined);
    throw insertError;
  }

  const row = inserted as DbPhotoRow;
  const photo = mapPhotoRow({ ...row, photo_likes: [] });
  const photos = await fetchPhotos();
  return { photo, photos };
}

export async function uploadPhotosToSupabase(params: {
  authorName: string;
  caption: string;
  files: PreparedPhotoFile[];
}): Promise<{ photo: PhotoEntry; photos: PhotoEntry[] }> {
  const uploaded = await uploadFilesToBucket(params.files);
  return savePhotoRecordToSupabase({
    authorName: params.authorName,
    caption: params.caption,
    items: uploaded,
  });
}

export async function updatePhotoInSupabase(params: {
  photoId: string;
  authorName: string;
  caption: string;
  keptStoragePaths: string[];
  newFiles?: PreparedPhotoFile[];
  newUploadedItems?: PhotoMediaItem[];
}): Promise<PhotoEntry[] | null> {
  const supabase = getSupabaseClient();

  const { data: existing, error: findError } = await supabase
    .from("photos")
    .select("id, image_url, storage_path")
    .eq("id", params.photoId)
    .maybeSingle();

  if (findError) throw findError;
  if (!existing) return null;

  const oldUrls = parseStringList(existing.image_url);
  const oldPaths = parseStringList(existing.storage_path);
  const oldItems: PhotoMediaItem[] = oldUrls.map((url, idx) => ({
    url,
    storagePath: oldPaths[idx] ?? "",
  }));

  const keptSet = new Set(params.keptStoragePaths);
  const keptItems = oldItems.filter((item) =>
    item.storagePath ? keptSet.has(item.storagePath) : keptSet.has(item.url)
  );
  const removedPaths = oldItems
    .filter((item) =>
      item.storagePath
        ? !keptSet.has(item.storagePath)
        : !keptSet.has(item.url)
    )
    .map((item) => item.storagePath)
    .filter(Boolean);

  const newlyUploaded =
    params.newUploadedItems && params.newUploadedItems.length > 0
      ? params.newUploadedItems
      : params.newFiles && params.newFiles.length > 0
      ? await uploadFilesToBucket(params.newFiles)
      : [];

  const finalItems = [...keptItems, ...newlyUploaded];
  if (finalItems.length === 0) {
    throw new Error("최소 1장 이상의 사진이 필요합니다.");
  }

  const { error: updateError } = await supabase
    .from("photos")
    .update({
      author_name: params.authorName,
      caption: params.caption,
      image_url: serializeStringList(finalItems.map((item) => item.url)),
      storage_path: serializeStringList(
        finalItems.map((item) => item.storagePath)
      ),
    })
    .eq("id", params.photoId);

  if (updateError) {
    if (newlyUploaded.length > 0) {
      await supabase.storage
        .from(PHOTOS_BUCKET)
        .remove(newlyUploaded.map((item) => item.storagePath))
        .catch(() => undefined);
    }
    throw updateError;
  }

  if (removedPaths.length > 0) {
    await supabase.storage
      .from(PHOTOS_BUCKET)
      .remove(removedPaths)
      .catch(() => undefined);
  }

  return fetchPhotos();
}

export async function togglePhotoLikeInSupabase(
  photoId: string,
  voterId: string
): Promise<{
  id: string;
  liked: boolean;
  likedBy: string[];
  likesCount: number;
} | null> {
  const supabase = getSupabaseClient();

  const { data: photoRow, error: photoError } = await supabase
    .from("photos")
    .select("id")
    .eq("id", photoId)
    .maybeSingle();

  if (photoError) throw photoError;
  if (!photoRow) return null;

  const { data: deletedRows, error: deleteError } = await supabase
    .from("photo_likes")
    .delete()
    .eq("photo_id", photoId)
    .eq("voter_id", voterId)
    .select("id");

  if (deleteError) throw deleteError;

  let liked = false;
  if (!deletedRows || deletedRows.length === 0) {
    const { error: insertError } = await supabase
      .from("photo_likes")
      .insert({ photo_id: photoId, voter_id: voterId });

    if (insertError && insertError.code !== "23505") {
      throw insertError;
    }
    liked = true;
  }

  const { data: likesRows, error: likesError } = await supabase
    .from("photo_likes")
    .select("voter_id")
    .eq("photo_id", photoId);

  if (likesError) throw likesError;

  const likedBy = ((likesRows ?? []) as DbPhotoLikeRow[]).map((r) => r.voter_id);
  return {
    id: photoId,
    liked,
    likedBy,
    likesCount: likedBy.length,
  };
}

export async function deletePhotoFromSupabase(photoId: string): Promise<boolean> {
  const supabase = getSupabaseClient();

  const { data: target, error: findError } = await supabase
    .from("photos")
    .select("id, storage_path")
    .eq("id", photoId)
    .maybeSingle();

  if (findError) throw findError;
  if (!target) return false;

  const { error: deleteError } = await supabase
    .from("photos")
    .delete()
    .eq("id", photoId);

  if (deleteError) throw deleteError;

  const storagePaths = parseStringList(target.storage_path).filter(Boolean);
  if (storagePaths.length > 0) {
    await supabase.storage
      .from(PHOTOS_BUCKET)
      .remove(storagePaths)
      .catch(() => undefined);
  }

  return true;
}
