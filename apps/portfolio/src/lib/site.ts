export const GITHUB_URL = 'https://github.com/Ameet9';
export const REPO_URL = `${GITHUB_URL}/Portfolio`;

/** GitHub link to a folder in this repository, e.g. `learning/dsa/trie`. */
export function sourceUrl(path: string): string {
  return `${REPO_URL}/tree/main/${path}`;
}

/** GitHub link to a file in this repository. */
export function fileUrl(path: string): string {
  return `${REPO_URL}/blob/main/${path}`;
}
