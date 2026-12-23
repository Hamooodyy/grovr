import type { HouseholdMember } from "../../lib/api";

/** "Sam Patel", or "sam" from sam@example.com when they haven't set a name */
export function memberName(m: { name: string | null; email: string | null }): string {
  return m.name?.trim() || m.email?.split("@")[0] || "Someone";
}

/** "Sam" */
export function memberFirstName(m: { name: string | null; email: string | null }): string {
  return memberName(m).split(/\s+/)[0];
}

/** The design's shared line: "Shared with Sam", "Shared with Sam and Alex", "Shared with Sam, Alex and 2 others" */
export function sharedWith(others: HouseholdMember[]): string | null {
  const names = others.map(memberFirstName);
  if (names.length === 0) return null;
  if (names.length === 1) return `Shared with ${names[0]}`;
  if (names.length === 2) return `Shared with ${names[0]} and ${names[1]}`;
  return `Shared with ${names[0]}, ${names[1]} and ${names.length - 2} other${names.length - 2 === 1 ? "" : "s"}`;
}
