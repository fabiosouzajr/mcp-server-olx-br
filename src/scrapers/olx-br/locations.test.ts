import { describe, expect, it } from 'vitest';
import { NonRetryableError } from '../base/scraper.interface.js';
import { resolveCity } from './locations.js';

describe('resolveCity', () => {
  it.each(['Ribeirão Preto', 'ribeirao preto', 'RIBEIRÃO  PRETO'])('resolves %s', name =>
    expect(resolveCity('SP', name)).toBe('regiao-de-ribeirao-preto/ribeirao-preto')
  );
  it.each([
    ['BA', 'Feira de Santana', 'regiao-de-feira-de-santana-e-alagoinhas/feira-de-santana'],
    ['PR', 'Londrina', 'regiao-de-londrina/londrina'],
    ['SP', "Santa Bárbara d'Oeste", 'grande-campinas/santa-barbara-doeste'],
    ['AM', 'Tefé', 'leste-do-amazonas/tefe'],
  ] as const)('finds the %s city %s outside the capital list', (uf, name, path) =>
    expect(resolveCity(uf, name)).toBe(path)
  );
  it.each([
    ['RJ', 'Três Rios', '3-rios'],
    ['RJ', 'Paraty', 'parati'],
    ['SP', 'Sete Barras', '7-barras'],
    ['SP', 'Embu das Artes', 'embu'],
  ] as const)('uses the spelling OLX has for %s %s', (uf, name, slug) =>
    expect(resolveCity(uf, name).split('/')[1]).toBe(slug)
  );
  it.each([
    ['PB', 'Campina Grande', 'paraiba/campina-grande-guarabira-e-regiao/campina-grande'],
    ['RN', 'Mossoró', 'rio-grande-do-norte/outras-cidades/mossoro'],
    ['CE', 'Caucaia', 'fortaleza-e-regiao/grande-fortaleza/caucaia'],
  ] as const)('adds the sub-area OLX needs for %s %s', (uf, name, path) =>
    expect(resolveCity(uf, name)).toBe(path)
  );
  it.each([
    ['SP', 'São Paulo', 'sao-paulo-e-regiao/centro'],
    ['RJ', 'Rio de Janeiro', 'rio-de-janeiro-e-regiao/centro'],
    ['MG', 'Belo Horizonte', 'belo-horizonte-e-regiao/barreiro'],
    ['PR', 'Curitiba', 'regiao-de-curitiba-e-paranagua/matriz'],
    ['RS', 'Porto Alegre', 'regioes-de-porto-alegre-torres-e-santa-cruz-do-sul/centro'],
    ['GO', 'Goiânia', 'grande-goiania-e-anapolis/regiao-central'],
    ['SC', 'Florianópolis', 'florianopolis-e-regiao/continente'],
  ] as const)('searches the whole of %s capital through a zone path', (uf, name, path) =>
    expect(resolveCity(uf, name)).toBe(path)
  );
  it.each(['Zona Sul', 'Zona Norte', 'Centro', 'Alphaville', 'Outras Cidades', 'Atlantis'])(
    'rejects %s',
    name => expect(() => resolveCity('SP', name)).toThrow(NonRetryableError)
  );
});
