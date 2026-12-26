import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ManagedPolicySummary } from "@t3tools/contracts/managedPolicy";
import { TELEMETRY_ENABLED } from "@t3tools/shared/telemetryPolicy";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { mSource, msg } from "gt-react";

import type { MessageResolver } from "../i18n/messages";

import { serverEnvironment } from "./server";
import { usePrimaryEnvironmentId } from "./environments";

const EMPTY_MANAGED_POLICY_ATOM = Atom.make<ManagedPolicySummary | undefined>(undefined).pipe(
  Atom.withLabel("web-managed-policy:empty"),
);

const managedPolicyAtomFamily = Atom.family((environmentId: EnvironmentId) =>
  Atom.make(
    (get): ManagedPolicySummary | undefined =>
      get(serverEnvironment.configValueAtom(environmentId))?.managedPolicy,
  ).pipe(Atom.withLabel(`web-managed-policy:${environmentId}`)),
);

/** The policy an environment's administrator applies, or undefined when it is unmanaged. */
export function useManagedPolicy(
  environmentId: EnvironmentId | null | undefined,
): ManagedPolicySummary | undefined {
  return useAtomValue(
    environmentId == null ? EMPTY_MANAGED_POLICY_ATOM : managedPolicyAtomFamily(environmentId),
  );
}

export function usePrimaryManagedPolicy(): ManagedPolicySummary | undefined {
  return useManagedPolicy(usePrimaryEnvironmentId());
}

/**
 * Why a control acting on several environments is unavailable: the first denial any target's
 * policy gives, since one refusing target refuses the whole action.
 */
export function firstManagedDenial(
  policies: Iterable<ManagedPolicySummary | undefined>,
  deny: (policy: ManagedPolicySummary | undefined) => string | undefined,
): string | undefined {
  for (const policy of policies) {
    const denial = deny(policy);
    if (denial !== undefined) return denial;
  }
  return undefined;
}

/** Shared by onboarding and the privacy notice in Settings. */
export function managedTelemetryOffMessage(
  policy: ManagedPolicySummary | undefined,
  resolve: MessageResolver = mSource,
): string | undefined {
  if (policy?.limits?.telemetry === false) {
    return resolve(msg`${{ organization: policy.organization }} turned off product usage data.`);
  }
  if (!TELEMETRY_ENABLED) {
    return resolve(msg`This build of T3 Code does not send product usage data.`);
  }
  return undefined;
}
