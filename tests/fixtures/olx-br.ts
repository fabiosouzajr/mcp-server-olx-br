// Synthetic olx.com.br data. Never commit captured pages: they hold sellers' names and ids.

const IMAGE = 'https://img.olx.com.br/images/34/342635501022878.jpg';
const LISTING_URL =
  'https://sp.olx.com.br/regiao-de-ribeirao-preto/ciclismo/bicicleta-aro-26-caloi-aluminio-1489436908';

export const searchAd = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  listId: 1489436908,
  subject: 'BICICLETA ARO 26 CALOI ALUMÍNIO ',
  priceValue: 'R$ 580',
  url: LISTING_URL,
  images: [{ original: IMAGE }],
  date: 1796994363,
  location: 'Ribeirão Preto, Jardim Botânico',
  locationDetails: {
    municipality: 'Ribeirão Preto',
    neighbourhood: 'Jardim Botânico',
    uf: 'SP',
    ddd: '16',
  },
  categoryName: 'Ciclismo',
  ...overrides,
});

const flightScript = (chunk: string): string =>
  `<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script>`;

export function searchPageHtml(opts: {
  ads: unknown[];
  totalOfAds: number;
  pageIndex?: number;
  pageSize?: number;
  topazioQuery?: string;
  featuredAds?: unknown[];
}): string {
  const ads = JSON.stringify(opts.ads);
  const payload =
    `{"ads":${ads},"pageIndex":${opts.pageIndex ?? 1},"totalOfAds":${opts.totalOfAds},` +
    `"pageSize":${opts.pageSize ?? 50},"topazioQuery":${JSON.stringify(opts.topazioQuery ?? '')},` +
    `"topoVipSelection":{"ads":${JSON.stringify(opts.featuredAds ?? [])}}}`;
  // The site cuts chunks mid-string, so cut this one inside the ads array.
  const middle = '{"ads":'.length + Math.floor(ads.length / 2);
  return `<html><body>${flightScript(payload.slice(0, middle))}${flightScript(payload.slice(middle))}</body></html>`;
}

export const listingDataJson = (adOverrides: Record<string, unknown> = {}): string =>
  JSON.stringify({
    ad: {
      listId: 1489436908,
      subject: 'BICICLETA ARO 26 CALOI ALUMÍNIO ',
      body: 'Pouco uso, estado excelente.',
      priceValue: 'R$ 580',
      showPrice: true,
      categoryName: 'Ciclismo',
      origListTime: 1787350060,
      friendlyUrl: LISTING_URL,
      professionalAd: false,
      user: { name: 'vendedor-teste' },
      images: [
        { original: IMAGE },
        { original: 'https://img.olx.com.br/images/36/361603742963914.jpg' },
      ],
      location: {
        neighbourhood: 'Jardim Botânico',
        municipality: 'Ribeirão Preto',
        uf: 'SP',
        zone: 'regiao-de-ribeirao-preto',
      },
      properties: [
        { name: 'category', label: 'Categoria', value: 'Ciclismo' },
        { name: 'sports_cycling_rim', label: 'Aro', value: 'Aro 26' },
      ],
      ...adOverrides,
    },
  });
