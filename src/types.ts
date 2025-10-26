export interface Store {
  name: string;
  storeId: string; // ID used in cookie (e.g., "711")
  butikId: string; // UUID used in the page (e.g., "e22591ff-9138-4bf1-ba2e-6bffe8b2ba29")
}

export interface Offer {
  productName: string;
  price: number;
  category: string;
  storeName: string; // Friendly name from config
  butikId: string; // UUID from the page
}

export interface Category {
  name: string;
  slug: string;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

export interface GetOffersParams {
  storeIds?: string[];
  categories?: string[];
}
