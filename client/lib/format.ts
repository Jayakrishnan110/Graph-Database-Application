const numberFormat = new Intl.NumberFormat('en-GB');
const currencyFormat = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0
});
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatNumber = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : numberFormat.format(value);

export const formatCurrency = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : currencyFormat.format(value);

export const formatDate = (value: string | null | undefined) => {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : dateFormat.format(parsed);
};

export const formatPercent = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : `${Math.round(value)}%`;

/** "2 tiers up", "direct" — used wherever a DEPENDS_ON depth is shown. */
export const formatDepth = (depth: number | null | undefined) => {
  if (depth === null || depth === undefined) return '—';
  if (depth === 0) return 'Direct';
  return `${depth} tier${depth === 1 ? '' : 's'} up`;
};

export const pluralise = (count: number, singular: string, plural = `${singular}s`) =>
  `${numberFormat.format(count)} ${count === 1 ? singular : plural}`;

/** Turns REQUIRES / SUPPLIED_BY into "Requires" / "Supplied by" for prose. */
export const humaniseRelationship = (type: string) => {
  const lower = type.toLowerCase().replace(/_/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};
