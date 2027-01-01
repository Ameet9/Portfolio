export interface BookAsset {
  id: string;
  page: number;
}

/**
 * Figures are named by their number in the book ("1-5"). Other kinds have a
 * prefix: T for tables, E for numbered examples, M for a chapter's opening map,
 * and p plus the page for code without a caption ("p7-json").
 */
const kinds = { T: 'table', E: 'example', M: 'map', p: 'code' } as const;

export type AssetKind = 'figure' | (typeof kinds)[keyof typeof kinds];

export const assetKind = (id: string): AssetKind => kinds[id[0] as keyof typeof kinds] ?? 'figure';

export const assetLabel = (id: string) => {
  const rest = id.slice(1);
  switch (assetKind(id)) {
    case 'table':
      return `Table ${rest}`;
    case 'example':
      return `Example ${rest}`;
    case 'map':
      return `Map for chapter ${rest}`;
    case 'code':
      return `Code on p. ${rest.split('-')[0]}`;
    default:
      return `Figure ${id}`;
  }
};

export const listAssets = (byPage: Record<number, string>): BookAsset[] =>
  Object.entries(byPage).flatMap(([page, ids]) =>
    ids.split(' ').map((id) => ({ id, page: Number(page) })),
  );

export const assetCounts = (assets: BookAsset[]) => {
  const counts: Partial<Record<AssetKind, number>> = {};
  for (const { id } of assets) counts[assetKind(id)] = (counts[assetKind(id)] ?? 0) + 1;
  return counts;
};
