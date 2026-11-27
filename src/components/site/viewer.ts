// Who is looking at a generated app. Until sign-in exists (M4) every real visitor is a "visitor";
// the builder preview can show the other states so founders see exactly what members see.

export type Viewer = { kind: "visitor" } | { kind: "member"; planIds: string[] } | { kind: "lapsed" };

export function viewerFromPreviewParam(value: string | undefined, planIds: string[]): Viewer {
  if (value === "lapsed") return { kind: "lapsed" };
  if (value === "member") return { kind: "member", planIds };
  if (value?.startsWith("member:")) {
    const plan = value.slice("member:".length);
    return planIds.includes(plan) ? { kind: "member", planIds: [plan] } : { kind: "visitor" };
  }
  return { kind: "visitor" };
}

/** Same rule as the database's has_content_access: any active plan, or one of the required ones. */
export function canOpen(viewer: Viewer, requiredPlanIds: string[]): boolean {
  if (viewer.kind !== "member") return false;
  return requiredPlanIds.length === 0 || requiredPlanIds.some((id) => viewer.planIds.includes(id));
}
