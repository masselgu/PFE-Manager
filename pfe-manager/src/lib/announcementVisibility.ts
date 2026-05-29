const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const GLOBAL_AUDIENCES = new Set(["All Users", "Students", "Teachers", "Admins"]);

type TeamRef = {
  name?: string;
  filiere?: string;
  encadrant?: string;
  supervisor?: string;
};

export function normalizeAudience(a: string): string {
  const raw = (a || "").trim();
  const lower = raw.toLowerCase();
  if (lower === "all" || lower === "all users") return "All Users";
  if (lower === "students" || lower === "student") return "Students";
  if (lower === "teachers" || lower === "teacher" || lower === "encadrants" || lower === "encadrant") {
    return "Teachers";
  }
  if (lower === "admins" || lower === "admin" || lower === "administrator") return "Admins";
  return raw;
}

export type AnnouncementVisibilityContext = {
  isAdmin: boolean;
  isStudent: boolean;
  isEncadrant: boolean;
  userName: string;
  myTeam: { name?: string; encadrant?: string; supervisor?: string } | null;
  supervisedTeams: { name?: string }[];
  allTeams: { encadrant?: string; supervisor?: string }[];
};

export function canSeeAnnouncement(
  announcement: {
    audience?: string;
    author?: string;
  },
  ctx: AnnouncementVisibilityContext
): boolean {
  if (ctx.isAdmin) return true;

  const aud = normalizeAudience(announcement.audience || "All Users");
  const author = announcement.author || "";
  const userNorm = normStr(ctx.userName);

  if (author && normStr(author) === userNorm) return true;

  // Global announcements — visible to every user
  if (aud === "All Users") return true;

  if (aud === "Students" && ctx.isStudent) return true;
  if (aud === "Teachers" && ctx.isEncadrant) return true;
  if (aud === "Admins" && ctx.isAdmin) return true;

  const teacherNames = [
    "mohamed tazi",
    "khalid benchekroun",
    "hassan el ouali",
    "hassan elouali",
    ...ctx.allTeams.map((t) => normStr(t.encadrant || t.supervisor || "")),
  ].filter(Boolean);

  const isFromTeacher = teacherNames.includes(normStr(author));
  const isFromMe = normStr(author) === userNorm;

  if (ctx.isStudent) {
    if (isFromTeacher && ctx.myTeam) {
      const isFromMyEncadrant =
        normStr(ctx.myTeam.encadrant || ctx.myTeam.supervisor || "") === normStr(author);
      if (!isFromMyEncadrant) return false;
    }
    if (ctx.myTeam) {
      if (aud === "My Teams" && normStr(ctx.myTeam.encadrant || ctx.myTeam.supervisor || "") === normStr(author)) {
        return true;
      }
      if (normStr(aud) === normStr(ctx.myTeam.name || "")) return true;
    }
  }

  if (ctx.isEncadrant) {
    if (isFromTeacher && !isFromMe) return false;
    if (author === "Admin" && aud === "Teachers") return true;
    const supervisedNames = ctx.supervisedTeams.map((t) => normStr(t.name || ""));
    if (supervisedNames.includes(normStr(aud))) return true;
  }

  return false;
}

/** Filière filter: role-wide broadcasts only when "All"; team / My Teams scoped by filière. */
export function announcementMatchesFiliereFilter(
  announcement: { audience?: string; author?: string },
  filterFiliere: string,
  teams: TeamRef[]
): boolean {
  if (filterFiliere === "All") return true;

  const nf = normStr(filterFiliere);
  const aud = normalizeAudience(announcement.audience || "");

  if (GLOBAL_AUDIENCES.has(aud)) return false;

  const team = teams.find((t) => normStr(t.name || "") === normStr(aud));
  if (team) return normStr(team.filiere || "") === nf;

  if (aud === "My Teams") {
    const authorNorm = normStr(announcement.author || "");
    return teams.some(
      (t) =>
        normStr(t.filiere || "") === nf &&
        normStr(t.encadrant || t.supervisor || "") === authorNorm
    );
  }

  return false;
}

/** Team filter: match team name or My Teams for that team; globals only when team is All. */
export function announcementMatchesTeamFilter(
  announcement: { audience?: string; author?: string },
  filterTeam: string,
  teams: TeamRef[]
): boolean {
  if (filterTeam === "All") return true;

  const nt = normStr(filterTeam);
  const aud = normalizeAudience(announcement.audience || "");

  if (GLOBAL_AUDIENCES.has(aud)) return false;

  if (aud === "My Teams") {
    const authorNorm = normStr(announcement.author || "");
    return teams.some(
      (t) =>
        normStr(t.name || "") === nt &&
        normStr(t.encadrant || t.supervisor || "") === authorNorm
    );
  }

  return normStr(aud) === nt;
}

/** Dashboard widget: newest by date, then id (ignores pinned). */
export function sortAnnouncementsByDateThenId<T extends { id?: number; time?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const ta = new Date(a.time || 0).getTime();
    const tb = new Date(b.time || 0).getTime();
    if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return tb - ta;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

/** Announcements page: pinned first, then date, then id. */
export function sortAnnouncementsNewestFirst<T extends { id?: number; pinned?: boolean; time?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    const ta = new Date(a.time || 0).getTime();
    const tb = new Date(b.time || 0).getTime();
    if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return tb - ta;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

export function pickLatestAnnouncement<T extends { id?: number; pinned?: boolean; time?: string }>(
  list: T[],
  ctx: AnnouncementVisibilityContext
): T | null {
  const visible = list.filter((a) => canSeeAnnouncement(a as { audience?: string; author?: string }, ctx));
  const sorted = sortAnnouncementsNewestFirst(visible);
  return sorted[0] ?? null;
}
