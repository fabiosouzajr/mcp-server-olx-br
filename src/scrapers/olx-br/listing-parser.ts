import { NonRetryableError } from '../base/scraper.interface.js';
import { formatLocation } from './format.js';
import { asArray, asNumber, asRecord, asString } from './json.js';
import type { Listing, ListingDetailsOptions, ListingId } from './types.js';

const formatChanged = (what: string) =>
  new NonRetryableError(`olx.com.br listing data format changed: ${what}`);

/** Parses the JSON OLX puts in `#initial-data` on a listing page. */
export function parseListingData(json: string, options: ListingDetailsOptions = {}): Listing {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw formatChanged('not valid JSON');
  }

  const ad = asRecord(asRecord(data)?.['ad']);
  if (!ad) throw formatChanged('ad not found');
  const listId = asNumber(ad['listId']);
  if (listId === undefined) throw formatChanged('ad.listId not found');
  const subject = asString(ad['subject']);
  if (subject === undefined) throw formatChanged('ad.subject not found');

  const price = ad['showPrice'] === false ? undefined : asString(ad['priceValue']);
  const description = asString(ad['body']);
  const place = asRecord(ad['location']) ?? {};
  const location = formatLocation({
    neighbourhood: asString(place['neighbourhood']),
    municipality: asString(place['municipality']),
    uf: asString(place['uf']),
  });
  const category = asString(ad['categoryName']);
  const listedAt = asNumber(ad['origListTime']);
  const images =
    options.includeImages === false
      ? []
      : asArray(ad['images'])
          .map(image => asString(asRecord(image)?.['original']))
          .filter(url => url !== undefined);
  const sellerName = asString(asRecord(ad['user'])?.['name']);
  const attributes = asArray(ad['properties']).flatMap(property => {
    const label = asString(asRecord(property)?.['label']);
    const value = asString(asRecord(property)?.['value']);
    return label && value ? [{ label, value }] : [];
  });

  return {
    id: String(listId) as ListingId,
    title: subject.trim(),
    url: asString(ad['friendlyUrl']) ?? `https://www.olx.com.br/vi/${listId}`,
    ...(price && { price }),
    ...(description && { description }),
    ...(location && { location }),
    ...(category && { category }),
    ...(listedAt !== undefined && { publishedAt: new Date(listedAt * 1000) }),
    ...(images.length > 0 && { imageUrl: images[0], images }),
    ...(options.includeSellerInfo !== false && {
      seller: {
        ...(sellerName && { name: sellerName }),
        professional: ad['professionalAd'] === true,
      },
    }),
    ...(attributes.length > 0 && { attributes }),
  };
}
