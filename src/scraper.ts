import { Store, Offer, Category } from './types.js';

const BASE_URL = 'https://web.matpriskollen.se';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour in milliseconds

interface CachedData {
  offers: Offer[];
  categories: Category[];
  timestamp: number;
}

let cache: CachedData | null = null;

/**
 * Decodes HTML entities using Node.js built-in HTML parser
 */
function decodeHtmlEntities(text: string): string {
  // Use a simple approach: create a temporary element-like behavior
  // Replace numeric entities and named entities
  return text
    .replace(/&#x([0-9A-Fa-f]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

/**
 * Formats store IDs into the cookie format expected by matpriskollen.se
 * Example: ["711", "3426"] => "%2C711%2C3426"
 */
function formatStoreIdsCookie(stores: Store[]): string {
  const storeIds = stores.map(s => s.storeId);
  return encodeURIComponent(',' + storeIds.join(','));
}

/**
 * Fetches the HTML from matpriskollen.se with the selected stores cookie
 */
async function fetchHTML(stores: Store[], path: string = ''): Promise<string> {
  const cookie = `_SelectedStores=${formatStoreIdsCookie(stores)}`;
  const url = path ? `${BASE_URL}${path}` : BASE_URL;
  
  const response = await fetch(url, {
    headers: {
      'Cookie': cookie,
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch data: ${response.status} ${response.statusText}`);
  }

  return await response.text();
}

/**
 * Fetches categories from the main page
 */
async function fetchCategories(stores: Store[]): Promise<Category[]> {
  const html = await fetchHTML(stores); // Fetch from main page, not /Offer
  const categories: Category[] = [];
  
  // Parse category links from "Varugrupper" section
  // Format: <a ... href="/Offer/ByCategory/{id}">{name}</a>
  const categoryRegex = /href="\/Offer\/ByCategory\/([a-f0-9-]+)">([^<]+)<\/a>/gi;
  let match;
  
  while ((match = categoryRegex.exec(html)) !== null) {
    const id = match[1];
    const name = decodeHtmlEntities(match[2]);
    
    categories.push({
      name,
      slug: id
    });
  }
  
  return categories;
}

/**
 * Parses the HTML to extract offers from a category page
 * The offers are in tables with specific CSS classes
 */
function parseOffersFromHTML(html: string, categoryName: string, stores: Store[]): Offer[] {
  const offers: Offer[] = [];
  
  // Create a map of butikId to store name for quick lookup
  const butikIdToName = new Map<string, string>();
  for (const store of stores) {
    butikIdToName.set(store.butikId, store.name);
  }
  
  // Parse offer rows from tables
  // Structure: <tr class="list-inline">...</tr>
  const rowRegex = /<tr class="list-inline">([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const rowHtml = rowMatch[1];
    
    // Extract product name (first part before <br/>)
    const productMatch = /<td class="offerlist__td_article">\s*([^<]+)/i.exec(rowHtml);
    
    // Extract price
    const priceMatch = /<td class="offerlist__td_price">([^<]+)<\/td>/i.exec(rowHtml);
    
    // Extract butikId from the add to cart element
    // Format: <td class="offerlist__td_add_to_cart">...<a ... ?butikId={uuid}...
    const butikIdMatch = /[?&]butikId=([a-f0-9-]{36})/i.exec(rowHtml);
    
    // Extract volume/quantity
    const volumeMatch = /<td class="offerlist__td_volume">([^<]+)<\/td>/i.exec(rowHtml);
    
    if (!productMatch || !priceMatch || !butikIdMatch) continue;
    
    const butikId = butikIdMatch[1];
    const storeName = butikIdToName.get(butikId);
    
    // Skip if this store is not in our config
    if (!storeName) continue;
    
    const productName = decodeHtmlEntities(productMatch[1]);
    
    const priceStr = priceMatch[1].trim();
    const volume = volumeMatch ? volumeMatch[1].trim() : '';
    
    // Parse price (format: "69,90/frp" or "299,00/kg")
    const priceValueMatch = /(\d+)[,.](\d+)/.exec(priceStr);
    if (!priceValueMatch) continue;
    
    const price = parseFloat(priceValueMatch[1] + '.' + priceValueMatch[2]);
    
    offers.push({
      productName: `${productName}${volume ? ' (' + volume + ')' : ''}`,
      price,
      category: categoryName,
      storeName,
      butikId
    });
  }
  
  return offers;
}

/**
 * Checks if cached data is still valid
 */
function isCacheValid(): boolean {
  if (!cache) return false;
  return Date.now() - cache.timestamp < CACHE_TTL;
}

/**
 * Fetches offers from matpriskollen.se with caching
 */
export async function scrapeOffers(stores: Store[]): Promise<{ offers: Offer[], categories: Category[] }> {
  if (isCacheValid() && cache) {
    console.error('[Cache] Using cached data');
    return { offers: cache.offers, categories: cache.categories };
  }
  
  console.error('[Scraper] Fetching fresh data from matpriskollen.se');
  
  try {
    // Fetch categories from the main page
    const categories = await fetchCategories(stores);
    console.error(`[Scraper] Found ${categories.length} categories`);
    
    // Fetch offers from each category page
    const allOffers: Offer[] = [];
    
    // Fetch all categories to ensure we don't miss important ones like vegetables and meat
    console.error(`[Scraper] Fetching offers from ${categories.length} categories...`);
    
    for (const category of categories) {
      try {
        const categoryUrl = `/Offer/ByCategory/${category.slug}`;
        const categoryHtml = await fetchHTML(stores, categoryUrl);
        const categoryOffers = parseOffersFromHTML(categoryHtml, category.name, stores);
        allOffers.push(...categoryOffers);
        console.error(`[Scraper] Found ${categoryOffers.length} offers in ${category.name}`);
      } catch (error) {
        console.error(`[Scraper] Error fetching category ${category.name}:`, error);
      }
    }
    
    // Update cache
    cache = {
      offers: allOffers,
      categories,
      timestamp: Date.now()
    };
    
    console.error(`[Scraper] Successfully scraped ${allOffers.length} offers across ${categories.length} categories`);
    
    return { offers: allOffers, categories };
  } catch (error) {
    console.error('[Scraper] Error:', error);
    
    // Return cached data if available, even if expired
    if (cache) {
      console.error('[Scraper] Returning stale cache due to error');
      return { offers: cache.offers, categories: cache.categories };
    }
    
    throw error;
  }
}

/**
 * Clears the cache (useful for testing)
 */
export function clearCache(): void {
  cache = null;
}
