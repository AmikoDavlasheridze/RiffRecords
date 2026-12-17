export const LOW_STOCK_THRESHOLD = 5;

export interface AdminUser {
  id: number;
  email: string;
  username: string;
  role: "Admin";
}

export interface AdminSession {
  token: string;
  user: AdminUser;
}

export interface LoginResponse {
  id: number;
  email: string;
  username: string;
  role: string | number;
  accessToken: string;
}

export interface UserMeResponse {
  id: number;
  email: string;
  username: string;
  role: string | number;
}

export type OrderStatus = "Placed" | "InTransit" | "Delivered" | "Cancelled";

export interface OrderItem {
  vinylId: number;
  albumTitle: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: number;
  userId: number;
  status: OrderStatus;
  fullName: string;
  address: string;
  city: string;
  phone: string;
  total: number;
  placedAt: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  items: OrderItem[];
}

export interface BandSummary {
  bandId: number;
  bandName: string;
  bandPicture: string;
  genre: string;
  slug: string;
}

export interface BandDetails extends BandSummary {
  bio: string | null;
  history: string | null;
  achievements: string[];
}

export interface SaveBandPayload {
  bandName: string;
  genre: string;
  bandPicture: string;
  bio: string;
  history: string;
  achievements: string[];
}

export interface VinylSummary {
  vinylId: number;
  albumTitle: string;
  price: number;
  releaseYear: number;
  image: string;
  stock: number;
  bandId: number;
  bandName: string;
}

export interface AdminTrack {
  id: number;
  trackNumber: number;
  name: string;
  durationSeconds: number | null;
  isFamous: boolean;
}

export interface VinylDetails extends VinylSummary {
  description: string | null;
  label: string | null;
  runtimeSeconds: number | null;
  tracks: AdminTrack[];
}

export interface CreateVinylPayload {
  albumTitle: string;
  price: number;
  releaseYear: number;
  image: string;
  bandId: number;
  initialStock: number;
  description: string | null;
  label: string | null;
  runtimeSeconds: number | null;
}

export interface UpdateVinylPayload {
  albumTitle: string;
  price: number;
  releaseYear: number;
  image: string;
  description: string | null;
  label: string | null;
  runtimeSeconds: number | null;
}

export interface UpsertTrackPayload {
  trackNumber: number;
  name: string;
  durationSeconds: number | null;
  isFamous: boolean;
}
