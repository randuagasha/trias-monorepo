import type { ApprovalExternalRefs, IncidentRecoveryCheck } from "../types/incident";

type RecoveryApproval = {
  externalRefs: ApprovalExternalRefs | null;
  prDraft: { targetFilePath: string } | null;
};

export function requiresPricingCheck(approval?: RecoveryApproval) {
  return Boolean(approval?.externalRefs?.githubPrNumber &&
    approval.prDraft?.targetFilePath === "src/services/pricing.ts");
}

export function recoveryReadiness(check: IncidentRecoveryCheck | null, approval?: RecoveryApproval) {
  if (!check) return "Not Verified";
  if (check.status !== "PASSED") return "Health Check Failed";

  const refs = approval?.externalRefs;
  const pr = check.prStatus;
  if (refs?.githubPrNumber && (!pr || pr.prNumber !== refs.githubPrNumber ||
      (refs.githubPrUrl && pr.prUrl !== refs.githubPrUrl))) {
    return "PR Unverified";
  }
  if (pr?.state === "closed" && !pr.merged) return "Closed Without Merge";

  if (requiresPricingCheck(approval)) {
    const ci = check.pricingCheck;
    if (!ci || !pr?.headSha || ci.headSha !== pr.headSha || !ci.runId) return "CI Unverified";
    if (ci.status !== "completed") return "Testing in Progress";
    if (ci.conclusion !== "success") return "CI Not Passed";
  }
  if (pr && (pr.draft || !pr.merged)) return "Waiting for Merge";
  return "Ready to Resolve";
}
