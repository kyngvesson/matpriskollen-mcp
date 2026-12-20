export interface Store {
  /** Store UUID on matpriskollen.se, e.g. "bbc399d2-bec0-433a-b212-d1efb9ead7ed". */
  storeKey: string;
  /** Display name. Optional in config: filled in from matpriskollen.se when missing. */
  name?: string;
}

export interface Offer {
  productName: string;
  brand: string | null;
  volume: string;
  /** Numeric sale price: the first number in priceText. */
  price: number | null;
  /** e.g. "11,90/frp" or "2 för 40,00" */
  priceText: string;
  /** e.g. "23,80/kg" */
  comparisonPrice: string;
  /** e.g. "19,90/frp" */
  regularPrice: string;
  discountPercent: number | null;
  /** e.g. "Gäller endast med Lidl Plus-appen." */
  condition: string;
  requiresMembership: boolean;
  origin: string | null;
  /** Main category, e.g. "Grönsaker" */
  category: string;
  /** e.g. "Färska Grönsaker" */
  subCategory: string | null;
  /** YYYY-MM-DD */
  validFrom: string;
  /** YYYY-MM-DD */
  validTo: string;
  storeName: string;
  storeKey: string;
}

export interface Category {
  name: string;
  offerCount: number;
}

export interface OfferFilter {
  stores?: string[];
  categories?: string[];
  search?: string;
}

export interface NearbyStore {
  id: number;
  key: string;
  name: string;
  chainName: string;
  offerCount: number;
  /** Distance in km, as a string, e.g. "0.67" */
  dist: string;
}

/** Offer as returned by /api/v1/stores/{key}/offers (only the fields we use). */
export interface ApiOffer {
  price?: string;
  comprice?: string;
  regular?: string;
  displayedDiscount?: number | null;
  condition?: string;
  description?: string;
  volume?: string;
  requiresMembershipCard?: boolean;
  validFrom?: number;
  validTo?: number;
  product?: {
    name?: string;
    origin?: string | null;
    brand?: { name?: string } | string | null;
    mainCategory?: { name?: string } | null;
    subCategory?: { name?: string } | null;
  };
}
