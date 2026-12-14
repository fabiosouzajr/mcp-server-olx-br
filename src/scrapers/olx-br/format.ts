/** "Jardim Botânico, Ribeirão Preto - SP", with whichever parts are present. */
export function formatLocation(parts: {
  neighbourhood?: string | null | undefined;
  municipality?: string | null | undefined;
  uf?: string | null | undefined;
}): string | undefined {
  const place = [parts.neighbourhood, parts.municipality].filter(Boolean).join(', ');
  return [place, parts.uf].filter(Boolean).join(' - ') || undefined;
}
