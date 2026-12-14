// Rebuilds src/scrapers/olx-br/locations.generated.ts.
// Run with: node scripts/generate-locations.mjs
//
// OLX addresses a city as /estado-<uf>/<region>/<city>, or for some cities as
// /estado-<uf>/<region>/<sub-area>/<city>. Its state sitemaps publish that path
// for only part of the cities (nearly all of SP and RJ). For the rest the table
// assumes <region>/<city>, taking the region from the city's telephone area code
// (DDD), which OLX's regions follow. A wrong entry cannot widen a search
// silently: OLX drops the location and assertSearchApplied reports it.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { format, resolveConfig } from 'prettier';

// Keep equal to the scraper's user agent; olx.com.br answers 403 without it.
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';

const DDD_CSV =
  'https://raw.githubusercontent.com/kelvins/municipios-brasileiros/503e2f70bbf1b4b7ec0b1f68b09086ccc38fe861/csv/municipios.csv';

// Measured on olx.com.br (ad URLs, ad area codes and state sitemaps), 2026-12-14.
// Goiás cities with DDD 61 have no default: they are listed only via a sitemap.
const REGIONS = {
  AC: { 68: 'acre' },
  AL: { 82: 'alagoas' },
  AP: { 96: 'amapa' },
  AM: { 92: 'regiao-de-manaus', 97: 'leste-do-amazonas' },
  BA: {
    71: 'grande-salvador',
    73: 'sul-da-bahia',
    74: 'regiao-de-juazeiro-e-jacobina',
    75: 'regiao-de-feira-de-santana-e-alagoinhas',
    77: 'regiao-de-vitoria-da-conquista-e-barreiras',
  },
  CE: { 85: 'fortaleza-e-regiao', 88: 'regiao-de-juazeiro-do-norte-e-sobral' },
  DF: { 61: 'distrito-federal-e-regiao' },
  ES: { 27: 'norte-do-espirito-santo', 28: 'sul-do-espirito-santo' },
  GO: { 62: 'grande-goiania-e-anapolis', 64: 'regiao-de-rio-verde-e-caldas-novas' },
  MA: { 98: 'regiao-de-sao-luis', 99: 'regiao-de-imperatriz-e-caxias' },
  MT: { 65: 'regiao-de-cuiaba', 66: 'regiao-de-rondonopolis-e-sinop' },
  MS: { 67: 'mato-grosso-do-sul' },
  MG: {
    31: 'belo-horizonte-e-regiao',
    32: 'regiao-de-juiz-de-fora',
    33: 'regiao-de-governador-valadares-e-teofilo-otoni',
    34: 'regiao-de-uberlandia-e-uberaba',
    35: 'regiao-de-pocos-de-caldas-e-varginha',
    37: 'regiao-de-divinopolis',
    38: 'regiao-de-montes-claros-e-diamantina',
  },
  PA: { 91: 'regiao-de-belem', 93: 'regiao-de-santarem', 94: 'regiao-de-maraba' },
  PB: { 83: 'paraiba' },
  PR: {
    41: 'regiao-de-curitiba-e-paranagua',
    42: 'regiao-de-ponta-grossa-e-guarapuava',
    43: 'regiao-de-londrina',
    44: 'regiao-de-maringa',
    45: 'regiao-de-foz-do-iguacu-e-cascavel',
    46: 'regiao-de-francisco-beltrao-e-pato-branco',
  },
  PE: { 81: 'grande-recife', 87: 'regiao-de-petrolina-e-garanhuns' },
  PI: { 86: 'regiao-de-teresina-e-parnaiba', 89: 'regiao-de-picos-e-floriano' },
  RJ: {
    21: 'rio-de-janeiro-e-regiao',
    22: 'norte-do-estado-do-rio',
    24: 'serra-angra-dos-reis-e-regiao',
  },
  RN: { 84: 'rio-grande-do-norte' },
  RS: {
    51: 'regioes-de-porto-alegre-torres-e-santa-cruz-do-sul',
    53: 'regioes-de-pelotas-rio-grande-e-bage',
    54: 'regioes-de-caxias-do-sul-e-passo-fundo',
    55: 'regioes-de-santa-maria-uruguaiana-e-cruz-alta',
  },
  RO: { 69: 'rondonia' },
  RR: { 95: 'roraima' },
  SC: {
    47: 'norte-de-santa-catarina',
    48: 'florianopolis-e-regiao',
    49: 'oeste-de-santa-catarina',
  },
  SP: {
    11: 'sao-paulo-e-regiao',
    12: 'vale-do-paraiba-e-litoral-norte',
    13: 'baixada-santista-e-litoral-sul',
    14: 'regiao-de-bauru-e-marilia',
    15: 'regiao-de-sorocaba',
    16: 'regiao-de-ribeirao-preto',
    17: 'regiao-de-sao-jose-do-rio-preto',
    18: 'regiao-de-presidente-prudente',
    19: 'grande-campinas',
  },
  SE: { 79: 'sergipe' },
  TO: { 63: 'tocantins' },
};

const CAPITALS = {
  AC: 'rio-branco',
  AL: 'maceio',
  AP: 'macapa',
  AM: 'manaus',
  BA: 'salvador',
  CE: 'fortaleza',
  DF: 'brasilia',
  ES: 'vitoria',
  GO: 'goiania',
  MA: 'sao-luis',
  MT: 'cuiaba',
  MS: 'campo-grande',
  MG: 'belo-horizonte',
  PA: 'belem',
  PB: 'joao-pessoa',
  PR: 'curitiba',
  PE: 'recife',
  PI: 'teresina',
  RJ: 'rio-de-janeiro',
  RN: 'natal',
  RS: 'porto-alegre',
  RO: 'porto-velho',
  RR: 'boa-vista',
  SC: 'florianopolis',
  SP: 'sao-paulo',
  SE: 'aracaju',
  TO: 'palmas',
};

// Cities whose OLX slug is not the IBGE name (from the SP and RJ sitemaps).
// locations.ts maps the IBGE name back to these.
const OLX_SLUGS = {
  'RJ/paraty': 'parati',
  'RJ/trajano-de-moraes': 'trajano-de-morais',
  'RJ/tres-rios': '3-rios',
  'SP/dois-corregos': '2-corregos',
  'SP/embu-das-artes': 'embu',
  'SP/florinea': 'florinia',
  'SP/santa-rita-do-passa-quatro': 'santa-rita-do-passa-4',
  'SP/sete-barras': '7-barras',
  'SP/tres-fronteiras': '3-fronteiras',
};

// Capitals OLX splits into zones; what follows their zones is a neighbourhood.
const ZONE_SPLIT = ['SP', 'RJ', 'MG', 'PR', 'RS', 'GO', 'SC'];

const slugify = name =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

// resolveCity compares names ignoring hyphens, as here.
const bare = slug => slug.replace(/-/g, '');

async function sitemapPaths(browser, uf) {
  const page = await browser.newPage({ userAgent: USER_AGENT });
  try {
    const response = await page.goto(`https://www.olx.com.br/${uf.toLowerCase()}/sitemap1.xml`);
    const body = await response.text();
    if (response.status() !== 200 || body.includes('cf-error-details')) {
      throw new Error(`olx.com.br answered ${response.status()} for the ${uf} sitemap; stopping`);
    }
    const pattern = new RegExp(`olx\\.com\\.br/estado-${uf.toLowerCase()}((?:/[a-z0-9-]+){2,3})/?<`, 'g');
    return [...body.matchAll(pattern)].map(match => match[1].slice(1).split('/'));
  } finally {
    await page.close();
  }
}

// IBGE municipality id to DDD.
const [header, ...rows] = (await (await get(DDD_CSV)).text()).trim().split('\n');
const columns = header.trim().split(',');
const dddById = new Map(
  rows.map(row => {
    const cells = row.trim().split(',');
    return [cells[columns.indexOf('codigo_ibge')], cells[columns.indexOf('ddd')]];
  })
);

const table = {};
const problems = [];
const browser = await chromium.launch();
try {
  for (const uf of Object.keys(CAPITALS)) {
    const url = `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`;
    const known = await (await get(url)).json();

    // The DDD default, keyed by hyphenless slug.
    const cities = new Map();
    for (const { id, nome } of known) {
      const ibgeSlug = slugify(nome);
      const slug = OLX_SLUGS[`${uf}/${ibgeSlug}`] ?? ibgeSlug;
      const region = REGIONS[uf][dddById.get(String(id))];
      cities.set(bare(slug), { slug, region, path: region });
    }

    // Published paths replace the default.
    let published = 0;
    const capitalId = known.find(c => slugify(c.nome) === CAPITALS[uf])?.id;
    const zonedRegion = ZONE_SPLIT.includes(uf) && REGIONS[uf][dddById.get(String(capitalId))];
    for (const segments of await sitemapPaths(browser, uf)) {
      const slug = segments.at(-1);
      const city = cities.get(bare(slug));
      if (!city) continue;
      const [region, subArea] = segments.slice(0, -1);
      // A city of another region is a namesake neighbourhood or zone.
      if (city.region && region !== city.region && uf !== 'GO') continue;
      if (subArea) {
        // Sitemap forms that OLX ignores (measured 2026-12-14).
        if (subArea === 'todas-as-cidades' || subArea === region) continue;
        // Under a city, the last segment is a neighbourhood; so is anything
        // under a capital's zone.
        if (cities.has(bare(subArea))) continue;
        const generic = subArea === 'outras-cidades' || subArea.startsWith('grande-');
        if (region === zonedRegion && !generic) continue;
      }
      published += 1;
      cities.set(bare(slug), { slug, region: city.region, path: segments.slice(0, -1).join('/') });
    }

    const entries = [...cities.values()].filter(city => city.path);
    if (!entries.some(city => city.slug === CAPITALS[uf])) {
      problems.push(`${uf}: capital ${CAPITALS[uf]} missing`);
    }
    if (entries.length < known.length * 0.9) {
      problems.push(`${uf}: ${known.length - entries.length} cities without a region`);
    }
    if (published === 0) problems.push(`${uf}: the sitemap published no city`);
    table[uf] = Object.fromEntries(
      entries.map(city => [city.slug, city.path]).sort(([a], [b]) => a.localeCompare(b))
    );
    console.log(`${uf}: ${entries.length} cities, ${published} published paths`);
    await new Promise(resolve => setTimeout(resolve, 4000));
  }
} finally {
  await browser.close();
}

if (problems.length > 0) {
  console.error(`Nothing written:\n${problems.join('\n')}`);
  process.exit(1);
}

const target = fileURLToPath(
  new URL('../src/scrapers/olx-br/locations.generated.ts', import.meta.url)
);
const source = `// Written by scripts/generate-locations.mjs. Do not edit by hand.
import type { Uf } from './types.js';

/** City slug to region path (\`<region>\` or \`<region>/<sub-area>\`), per state. */
export const CITY_REGIONS: Readonly<Record<Uf, Readonly<Record<string, string>>>> = ${JSON.stringify(table)};
`;
await writeFile(target, await format(source, { ...(await resolveConfig(target)), filepath: target }));
console.log(`Wrote ${target}`);
