export type NavBadgeSection = "announcements" | "defenses" | "submissions" | "messages";

type ProfileLike = {
  id?: number;
  email?: string;
  code_apogee?: string;
  name?: string;
};

const LEGACY_KEY: Partial<Record<NavBadgeSection, string>> = {
  announcements: "lastSeenAnnId",
  defenses: "lastSeenDefId",
  submissions: "lastSeenSubId",
};

/** Stable key — user id survives profile/email/name refresh after server restart. */
export function getNavBadgeUserKey(profile: ProfileLike): string {
  if (profile.id != null && Number.isFinite(profile.id)) {
    return `uid_${profile.id}`;
  }
  const parts = [profile.email, profile.code_apogee, profile.name]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  return parts.join("|") || "default";
}

function storageKey(profile: ProfileLike, section: NavBadgeSection): string {
  return `pfe_nav_seen_${getNavBadgeUserKey(profile)}_${section}`;
}

function legacyKeys(profile: ProfileLike, section: NavBadgeSection): string[] {
  const keys: string[] = [];
  const legacySuffix = LEGACY_KEY[section];
  if (legacySuffix) {
    const legacyUser = profile.email || profile.name || "default";
    keys.push(`${legacyUser}_${legacySuffix}`);
  }
  const nameKey = [profile.email, profile.code_apogee, profile.name]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join("|") || "default";
  keys.push(`pfe_nav_seen_${nameKey}_${section}`);
  return keys;
}

function readStoredId(profile: ProfileLike, section: NavBadgeSection): number {
  const key = storageKey(profile, section);
  let raw = localStorage.getItem(key);

  if (raw == null) {
    for (const legacyKey of legacyKeys(profile, section)) {
      if (legacyKey === key) continue;
      raw = localStorage.getItem(legacyKey);
      if (raw != null) {
        localStorage.setItem(key, raw);
        break;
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
  if (maxId <= 0) return readStoredId(profile, section);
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
