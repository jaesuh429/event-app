export type Temperature = "HOT" | "ICE";

export interface DrinkMenuItem {
  name: string;
  iceOnly: boolean;
}

export interface DrinkOrder {
  participantId: number;
  name: string;
  drink: string | null;
  temperature: Temperature | null;
  updatedAt: string | null;
}

export interface PhotoMediaItem {
  url: string;
  storagePath: string;
}

export interface PhotoEntry {
  id: string;
  authorName: string;
  caption: string;
  imageUrl: string;
  storagePath: string;
  images: PhotoMediaItem[];
  likedBy: string[];
  createdAt: string;
}

export interface MoimData {
  orders: DrinkOrder[];
  photos: PhotoEntry[];
  setupRequired?: boolean;
  setupError?: string;
}
