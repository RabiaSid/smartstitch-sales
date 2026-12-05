import type { BuyerCategory, EngineSettings, ProductInterest } from './types'

export const DEFAULT_ENGINE_SETTINGS: EngineSettings = {
  searxngUrl: process.env.SEARXNG_URL || 'http://localhost:8080',
  maxPagesPerDomain: Number(process.env.MAX_PAGES_PER_DOMAIN || 6),
  crawlConcurrency: Number(process.env.CRAWL_CONCURRENCY || 2),
  crawlDelayMs: Number(process.env.CRAWL_DELAY_MS || 1500),
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 15000),
  searchPages: 2,
  qualifyThreshold: 60,
  userAgent: process.env.CRAWLER_USER_AGENT || 'SmartStitchLeadResearchBot/1.0 (+https://smartstitch.online)',
  extraExcludedDomains: [],
}

export const BUYER_CATEGORIES: { id: BuyerCategory; label: string; terms: string[] }[] = [
  { id: 'streetwear_brand', label: 'Streetwear brand', terms: ['streetwear brand', 'streetwear clothing label'] },
  { id: 'clothing_brand', label: 'Clothing brand', terms: ['independent clothing brand', 'fashion brand'] },
  { id: 'fashion_retailer', label: 'Fashion retailer (own label)', terms: ['fashion boutique own label', 'clothing store own brand'] },
  { id: 'apparel_wholesaler', label: 'Apparel wholesaler', terms: ['clothing wholesaler', 'apparel distributor'] },
  { id: 'private_label_brand', label: 'Private-label brand', terms: ['private label clothing brand', 'own label apparel'] },
  { id: 'promotional_supplier', label: 'Promotional / uniform supplier', terms: ['promotional clothing supplier', 'workwear uniforms supplier'] },
]

export const PRODUCT_INTERESTS: { id: ProductInterest; label: string; query: string }[] = [
  { id: 't-shirts', label: 'T-shirts', query: 't shirts' },
  { id: 'polo-shirts', label: 'Polo shirts', query: 'polo shirts' },
  { id: 'hoodies', label: 'Hoodies', query: 'hoodies' },
  { id: 'sweatshirts', label: 'Sweatshirts', query: 'sweatshirts' },
  { id: 'oversized', label: 'Oversized apparel', query: 'oversized' },
  { id: 'sportswear', label: 'Sportswear', query: 'sportswear' },
]

/** Words that show a product on a page (several languages, lower-case). */
export const PRODUCT_WORDS: Record<ProductInterest, string[]> = {
  't-shirts': ['t-shirt', 't shirt', 'tshirt', 'tee', 'tees', 'camiseta', 'maglietta'],
  'polo-shirts': ['polo shirt', 'polo shirts', 'polos', 'poloshirt'],
  hoodies: ['hoodie', 'hoodies', 'hooded sweatshirt', 'kapuzenpullover', 'sweat à capuche', 'sweat a capuche', 'capuchon', 'sudadera con capucha'],
  sweatshirts: ['sweatshirt', 'sweatshirts', 'crewneck', 'pullover', 'sweater', 'trui', 'sudadera'],
  oversized: ['oversized', 'oversize', 'boxy fit', 'relaxed fit'],
  sportswear: ['sportswear', 'activewear', 'athleisure', 'gym wear', 'sportbekleidung', 'training wear'],
}

/** Signal phrases, lower-case. Matches are kept as evidence snippets. */
export const SIGNAL_WORDS = {
  ownBrand: ['our collection', 'new collection', 'our brand', 'designed in', 'new arrivals', 'new drop', 'latest drop', 'shop now', 'shop the collection', 'unsere kollektion', 'notre collection', 'onze collectie', 'eigene marke'],
  wholesale: ['wholesale', 'b2b', 'bulk order', 'bulk orders', 'trade account', 'stockist', 'stockists', 'become a retailer', 'großhandel', 'grosshandel', 'groothandel', 'vente en gros', 'retailer inquiries'],
  privateLabel: ['private label', 'own label', 'white label', 'custom apparel', 'custom clothing', 'custom merch', 'merchandise', 'made to order', 'eigenmarke', 'marque blanche', 'personalised', 'personalized'],
  manufacturer: ['clothing manufacturer', 'apparel manufacturer', 'garment manufacturer', 'garment factory', 'our factory', 'we manufacture', 'oem', 'odm', 'production facility', 'textile mill', 'bekleidungshersteller'],
}

/** Search results from these hosts are never company websites. */
export const EXCLUDED_HOSTS = [
  // marketplaces
  'amazon.', 'ebay.', 'etsy.com', 'zalando.', 'asos.com', 'aboutyou.', 'alibaba.com', 'aliexpress.', 'temu.com', 'shein.com', 'walmart.com', 'otto.de', 'bol.com', 'cdiscount.com', 'farfetch.com', 'depop.com', 'vinted.', 'redbubble.com', 'teepublic.com', 'spreadshirt.', 'printful.com', 'printify.com',
  // social and video
  'instagram.com', 'facebook.com', 'tiktok.com', 'pinterest.', 'youtube.com', 'linkedin.com', 'twitter.com', 'x.com', 'reddit.com', 'threads.net', 'snapchat.com',
  // directories, reviews, maps, jobs, reference
  'yelp.', 'yellowpages', 'gelbeseiten.de', 'tripadvisor.', 'trustpilot.com', 'google.', 'maps.apple.com', 'wikipedia.org', 'wikidata.org', 'indeed.', 'glassdoor.', 'stepstone.', 'monster.', 'kompass.com', 'europages.', 'crunchbase.com', 'zoominfo.com', 'dnb.com', 'opencorporates.com', 'bloomberg.com',
  // publishers and blogs
  'medium.com', 'substack.com', 'forbes.com', 'vogue.', 'gq.', 'highsnobiety.com', 'hypebeast.com', 'businessoffashion.com', 'wordpress.com', 'blogspot.com',
]

/** Pages worth visiting on a company site, in priority order (matched against link text and path). */
export const CRAWL_PAGE_HINTS = [
  { kind: 'contact', words: ['contact', 'kontakt', 'contacto', 'contatti', 'get in touch'] },
  { kind: 'about', words: ['about', 'our story', 'über uns', 'ueber-uns', 'uber-uns', 'a propos', 'à propos', 'over ons', 'who we are'] },
  { kind: 'wholesale', words: ['wholesale', 'b2b', 'trade', 'stockist', 'großhandel', 'grosshandel', 'groothandel'] },
  { kind: 'legal', words: ['impressum', 'imprint', 'legal notice', 'mentions légales', 'mentions legales', 'colofon'] },
  { kind: 'private', words: ['private label', 'custom', 'merch', 'manufacturing'] },
  { kind: 'collections', words: ['collections', 'shop', 'products', 'kollektion', 'collection'] },
] as const

export const COUNTRY_NAMES: Record<string, string[]> = {
  DE: ['germany', 'deutschland', 'allemagne'],
  NL: ['netherlands', 'nederland', 'holland', 'the netherlands'],
  GB: ['united kingdom', 'england', 'scotland', 'wales', 'great britain', ' uk '],
  FR: ['france'],
  AE: ['united arab emirates', 'uae', 'dubai', 'abu dhabi', 'sharjah'],
  US: ['united states', 'usa', 'u.s.a.'],
  BE: ['belgium', 'belgië', 'belgique'],
  AT: ['austria', 'österreich'],
  CH: ['switzerland', 'schweiz', 'suisse'],
  ES: ['spain', 'españa'],
  IT: ['italy', 'italia'],
  SE: ['sweden', 'sverige'],
  DK: ['denmark', 'danmark'],
  IE: ['ireland'],
  CA: ['canada'],
  AU: ['australia'],
  SA: ['saudi arabia'],
}

export const COUNTRY_LABEL: Record<string, string> = {
  DE: 'Germany', NL: 'Netherlands', GB: 'United Kingdom', FR: 'France', AE: 'United Arab Emirates', US: 'United States',
  BE: 'Belgium', AT: 'Austria', CH: 'Switzerland', ES: 'Spain', IT: 'Italy', SE: 'Sweden', DK: 'Denmark', IE: 'Ireland',
  CA: 'Canada', AU: 'Australia', SA: 'Saudi Arabia',
}

export const COUNTRY_TLD: Record<string, string> = {
  DE: 'de', NL: 'nl', GB: 'uk', FR: 'fr', AE: 'ae', BE: 'be', AT: 'at', CH: 'ch', ES: 'es', IT: 'it', SE: 'se', DK: 'dk', IE: 'ie', CA: 'ca', AU: 'au', SA: 'sa',
}

export const COUNTRY_PHONE: Record<string, string> = {
  DE: '+49', NL: '+31', GB: '+44', FR: '+33', AE: '+971', US: '+1', BE: '+32', AT: '+43', CH: '+41', ES: '+34', IT: '+39', SE: '+46', DK: '+45', IE: '+353', CA: '+1', AU: '+61', SA: '+966',
}

/** Search language per country (the query words stay English: SearXNG passes language through). */
export const COUNTRY_LANGUAGE: Record<string, string> = { DE: 'de', AT: 'de', CH: 'de', NL: 'nl', BE: 'nl', FR: 'fr', ES: 'es', IT: 'it', SE: 'sv', DK: 'da' }
