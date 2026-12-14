import { NonRetryableError } from '../base/scraper.interface.js';
import { CITY_REGIONS } from './locations.generated.js';
import type { Uf } from './types.js';

/**
 * Cities OLX splits into zones and gives no slug of their own. Any zone segment
 * applies the whole municipality; these are the ones the site itself navigates to.
 */
const ZONE_SEGMENTS: Readonly<Record<string, string>> = {
  'SP/sao-paulo': 'centro',
  'RJ/rio-de-janeiro': 'centro',
  'MG/belo-horizonte': 'barreiro',
  'PR/curitiba': 'matriz',
  'RS/porto-alegre': 'centro',
  'GO/goiania': 'regiao-central',
  'SC/florianopolis': 'continente',
};

/** IBGE names OLX spells differently; see OLX_SLUGS in the generator. */
const OLX_SPELLINGS: Readonly<Record<string, string>> = {
  'RJ/paraty': 'parati',
  'RJ/trajanodemoraes': 'trajano-de-morais',
  'RJ/tresrios': '3-rios',
  'SP/doiscorregos': '2-corregos',
  'SP/embudasartes': 'embu',
  'SP/florinea': 'florinia',
  'SP/santaritadopassaquatro': 'santa-rita-do-passa-4',
  'SP/setebarras': '7-barras',
  'SP/tresfronteiras': '3-fronteiras',
};

const normalize = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[\s'’-]/g, '');

/** Returns the `<region-slug>/<city-slug>` path OLX uses for a city. */
export function resolveCity(state: Uf, city: string): string {
  const name = normalize(city);
  const wanted = normalize(OLX_SPELLINGS[`${state}/${name}`] ?? name);
  const match = Object.entries(CITY_REGIONS[state]).find(([slug]) => normalize(slug) === wanted);
  if (!match) {
    throw new NonRetryableError(
      `unknown city "${city}" in ${state}: search the whole state instead`
    );
  }
  const [slug, region] = match;
  return `${region}/${ZONE_SEGMENTS[`${state}/${slug}`] ?? slug}`;
}
