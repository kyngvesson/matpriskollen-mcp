export interface Store {
  name: string;     // Friendly name
  storeKey: string; // Store UUID on matpriskollen.se (e.g. "bbc399d2-bec0-433a-b212-d1efb9ead7ed")
}

export interface Offer {
  productName: string;
  brand: string | null;
  volume: string;
  price: number | null;       // Numeric sale price (first number in priceText)
  priceText: string;          // e.g. "11,90/frp" or "2 för 40,00"
  comparisonPrice: string;    // e.g. "23,80/kg"
  regularPrice: string;       // e.g. "19,90/frp"
  discountPercent: number | null;
  condition: string;          // e.g. "Gäller endast med Lidl Plus-appen."
  requiresMembership: boolean;
  origin: string | null;
  category: string;           // Main category, e.g. "Grönsaker"
  subCategory: string | null; // e.g. "Färska Grönsaker"
  validFrom: string;          // YYYY-MM-DD
  validTo: string;            // YYYY-MM-DD
  storeName: string;          // Friendly name from config
  storeKey: string;
}

export interface Category {
  name: string;
  offerCount: number;
}

export interface GetOffersParams {
  stores?: string[];
  categories?: string[];
  search?: string;
}
