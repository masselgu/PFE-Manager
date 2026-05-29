export type NavBadgeSection = "announcements" | "defenses" | "submissions" | "messages";

type ProfileLike = {
  email?: string;
  code_apogee?: string;
  name?: string;
};

const LEGACY_KEY: Partial<Record<NavBadgeSection, string>> = {
  announcements: "lastSeenAnnId",
  defenses: "lastSeenDefId",
  submissions: "lastSeenSubId",
};

export function getNavBadgeUserKey(profile: ProfileLike): string {
  const parts = [profile.email, profile.code_apogee, profile.name]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  return parts.join("|") || "default";
}

function storageKey(profile: ProfileLike, section: NavBadgeSection): string {
  return `pfe_nav_seen_${getNavBadgeUserKey(profile)}_${section}`;
}

function readStoredId(profile: ProfileLike, section: NavBadgeSection): number {
  const key = storageKey(profile, section);
  let raw = localStorage.getItem(key);

  if (raw == null) {
    const legacySuffix = LEGACY_KEY[section];
    if (legacySuffix) {
      const legacyUser = profile.email || profile.name || "default";
      raw = localStorage.getItem(`${legacyUser}_${legacySuffix}`);
      if (raw != null) {
        localStorage.setItem(key, raw);
      }
    }
  }

  const parsed = parseInt(raw || "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getLastSeenId(profile: ProfileLike, section: NavBadgeSection): number {
  return readStoredId(profile, section);
}

export function markNavSectionSeen(
  profile: ProfileLike,
  section: NavBadgeSection,
  items: { id?: number }[]
): number {
  const maxId = items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
  const key = storageKey(profile, section);
  const next = Math.max(readStoredId(profile, section), maxId);
  localStorage.setItem(key, String(next));
  return next;
}

export function countUnseenItems(items: { id?: number }[], lastSeenId: number): number {
  return items.filter((item) => (Number(item.id) || 0) > lastSeenId).length;
}

export const NAV_BADGES_UPDATED_EVENT = "pfe-nav-badges-updated";

export function notifyNavBadgesUpdated() {
  window.dispatchEvent(new CustomEvent(NAV_BADGES_UPDATED_EVENT));
}
