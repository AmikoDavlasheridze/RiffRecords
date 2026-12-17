export type UserRole = "Admin" | "Customer" | 0 | 1;

export interface User {
  id: number;
  email: string;
  username: string;
  role: UserRole;
}

export interface AuthSession {
  token: string;
  user: User;
}

export interface LoginResponse extends User {
  accessToken: string;
}

export interface BandSummary {
  bandId: number;
  bandName: string;
  bandPicture: string;
  genre: string;
  slug: string;
}

export interface Track {
  trackNumber: number;
  name: string;
  durationSeconds: number | null;
  isFamous: boolean;
}

export interface BandVinyl {
  vinylId: number;
  albumTitle: string;
  price: number;
  releaseYear: number;
  image: string;
  stock: number;
  description: string | null;
  label: string | null;
  runtimeSeconds: number | null;
  tracks: Track[];
}

export interface BandDetails extends BandSummary {
  bio: string | null;
  history: string | null;
  achievements: string[];
  vinyls: BandVinyl[];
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

export interface CartItem {
  productId: string;
  albumTitle: string;
  price: number;
  image: string;
  qty: number;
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

export interface CreateOrderItemPayload {
  vinylId: number;
  quantity: number;
}

export interface CreateOrderPayload {
  fullName: string;
  address: string;
  city: string;
  phone: string;
  items: CreateOrderItemPayload[];
}
