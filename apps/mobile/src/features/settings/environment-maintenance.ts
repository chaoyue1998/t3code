import {
  AuthEnvironmentMaintainScope,
  sessionGrantsScope,
  type AuthSessionState,
} from "@t3tools/contracts/auth";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  cliReleaseChannelOf,
  cliReleaseFeed,
  cliReleaseIndexPageUrl,
  newestCliReleaseVersion,
} from "@t3tools/shared/cliRelease";
import { compareSemverVersions } from "@t3tools/shared/semver";
import { getMessages, msg } from "gt-react-native";
import * as Schema from "effect/Schema";

export function canMaintainEnvironment(session: AuthSessionState | null, connected: boolean) {
  return (
    connected &&
    session?.authenticated === true &&
    sessionGrantsScope(session, AuthEnvironmentMaintainScope)
  );
}

export function supportsEnvironmentUpdate(
  capabilities: Pick<ExecutionEnvironmentCapabilities, "serverSelfUpdate" | "desktopAppUpdate">,
) {
  return (
    capabilities.serverSelfUpdate !== undefined &&
    (capabilities.serverSelfUpdate !== "desktop-managed" || capabilities.desktopAppUpdate === true)
  );
}

export function canUpdateEnvironmentProvider(provider: ServerProvider) {
  const compatibility = provider.compatibilityAdvisory?.latestVersionStatus;
  return (
    provider.installed &&
    provider.availability !== "unavailable" &&
    provider.versionAdvisory?.status === "behind_latest" &&
    provider.versionAdvisory.canUpdate &&
    provider.versionAdvisory.latestVersion !== null &&
    compatibility !== "broken" &&
    compatibility !== "unsupported" &&
    provider.updateState?.status !== "running" &&
    provider.updateState?.status !== "queued"
  );
}

const Release = Schema.Struct({
  tag_name: Schema.String,
  draft: Schema.optionalKey(Schema.Boolean),
  prerelease: Schema.optionalKey(Schema.Boolean),
});
const decodeRelease = Schema.decodeUnknownSync(Release);
const decodeReleases = Schema.decodeUnknownSync(Schema.Array(Release));

async function fetchReleases(url: string, accept: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, headers: { Accept: accept } });
  if (!response.ok) {
    throw new Error(
      (await getMessages())(
        msg`Could not check releases (${{ status: response.status }}). Try again.`,
      ),
    );
  }
  return response;
}

export async function findEnvironmentUpdate(
  currentVersion: string,
  signal: AbortSignal,
  noTelemetryBuild = false,
) {
  const channel = cliReleaseChannelOf(currentVersion);
  // Public release pages avoid the anonymous API quota shared by devices on the same network.
  const feed = cliReleaseFeed(currentVersion, noTelemetryBuild);
  let version: string | undefined;
  if (channel === "stable") {
    const latest = await fetchReleases(feed.latest, "application/json", signal)
      .then(async (response) => decodeRelease(await response.json()))
      .catch((error: unknown) => {
        // A fork with only historical prereleases has no GitHub Latest yet.
        if (!feed.legacyFork || signal.aborted) throw error;
        return undefined;
      });
    if (latest) version = newestCliReleaseVersion([latest], channel);
  }
  if (channel !== "stable" || (feed.legacyFork && version === undefined)) {
    const response = await fetchReleases(feed.atom, "application/atom+xml", signal);
    const releases = Array.from(
      (await response.text()).matchAll(/<id>tag:github\.com,2008:Repository\/\d+\/([^<]+)<\/id>/g),
      ([, tag_name = ""]) => ({ tag_name }),
    );
    version = newestCliReleaseVersion(releases, channel, feed);
  }

  // The feed only includes ten releases, so later nightlies can displace a published preview.
  for (let page = 1; version === undefined; page++) {
    const response = await fetchReleases(
      cliReleaseIndexPageUrl(feed.repository, page),
      "application/vnd.github+json",
      signal,
    );
    const releases = decodeReleases(await response.json());
    version = newestCliReleaseVersion(releases, channel, feed);
    if (releases.length < 100) break;
  }

  if (version === undefined)
    throw new Error((await getMessages())(msg`No ${{ channel }} release was found.`));
  return compareSemverVersions(version, currentVersion) > 0 ? version : null;
}
