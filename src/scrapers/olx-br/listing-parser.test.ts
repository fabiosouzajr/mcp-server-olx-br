import { describe, expect, it } from 'vitest';
import { listingDataJson } from '../../../tests/fixtures/olx-br.js';
import { NonRetryableError } from '../base/scraper.interface.js';
import { parseListingData } from './listing-parser.js';

describe('parseListingData', () => {
  it('maps the ad', () => {
    expect(parseListingData(listingDataJson())).toEqual({
      id: '1489436908',
      title: 'BICICLETA ARO 26 CALOI ALUMÍNIO',
      price: 'R$ 580',
      description: 'Pouco uso, estado excelente.',
      location: 'Jardim Botânico, Ribeirão Preto - SP',
      category: 'Ciclismo',
      url: 'https://sp.olx.com.br/regiao-de-ribeirao-preto/ciclismo/bicicleta-aro-26-caloi-aluminio-1489436908',
      publishedAt: new Date(1787350060 * 1000),
      imageUrl: 'https://img.olx.com.br/images/34/342635501022878.jpg',
      images: [
        'https://img.olx.com.br/images/34/342635501022878.jpg',
        'https://img.olx.com.br/images/36/361603742963914.jpg',
      ],
      seller: { name: 'vendedor-teste', professional: false },
      attributes: [
        { label: 'Categoria', value: 'Ciclismo' },
        { label: 'Aro', value: 'Aro 26' },
      ],
    });
  });

  it('omits images and seller when not requested', () => {
    const listing = parseListingData(listingDataJson(), {
      includeImages: false,
      includeSellerInfo: false,
    });
    expect(listing).not.toHaveProperty('images');
    expect(listing).not.toHaveProperty('imageUrl');
    expect(listing).not.toHaveProperty('seller');
  });

  it('hides the price when OLX does', () => {
    expect(parseListingData(listingDataJson({ showPrice: false })).price).toBeUndefined();
  });

  it('rejects data without an ad', () => {
    expect(() => parseListingData('{"urls":{}}')).toThrow(NonRetryableError);
    expect(() => parseListingData('not json')).toThrow(NonRetryableError);
    expect(() => parseListingData('{"ad":{"listId":"1"}}')).toThrow(NonRetryableError);
  });
});
