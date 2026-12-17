export const FORK_RELEASE_REPOSITORY = "chaoyue1998/t3code";
export const UPSTREAM_RELEASE_REPOSITORY = "pingdotgg/t3code";
export const FORK_RELEASES_PAGE_URL = `https://github.com/${FORK_RELEASE_REPOSITORY}/releases`;
export type ReleaseRepository = typeof FORK_RELEASE_REPOSITORY | typeof UPSTREAM_RELEASE_REPOSITORY;

export function isLegacyForkVersion(version: string): boolean {
  return /^\d+\.\d+\.\d+-no-telemetry\.(?:0|[1-9]\d*)$/.test(version);
}
