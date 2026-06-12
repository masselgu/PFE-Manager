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
  isChefFiliere?: boolean;
  isChefDept?: boolean;
  userName: string;
  myTeam: { name?: string; encadrant?: string; supervisor?: string } | null;
  supervisedTeams: { name?: string }[];
  scopeTeams?: TeamRef[];
  allTeams: { encadrant?: string; supervisor?: string; name?: string; filiere?: string }[];
};

function announcementInTeamScope(
  announcement: { audience?: string; author?: string },
  scopedTeams: TeamRef[],
  allTeams: TeamRef[]
): boolean {
  if (!scopedTeams.length) return false;

  const aud = normalizeAudience(announcement.audience || "");
  const authorNorm = normStr(announcement.author || "");
  const scopedNames = new Set(scopedTeams.map((t) => normStr(t.name || "")));

  if (scopedNames.has(normStr(aud))) return true;

  const authorSupervisesInScope = allTeams.some(
    (t) =>
      scopedNames.has(normStr(t.name || "")) &&
      normStr(t.encadrant || t.supervisor || "") === authorNorm
  );

  if (aud === "My Teams") return authorSupervisesInScope;
  if (GLOBAL_AUDIENCES.has(aud)) return authorSupervisesInScope;
  return false;
}

export type ScopeTeamRef = TeamRef;

/** Teams visible for submissions/defenses/filters — chefs use API-scoped /teams/, encadrants use supervised teams. */
export function getViewerScopeTeams(
  allTeams: ScopeTeamRef[],
  supervisedTeams: ScopeTeamRef[],
  opts: { isAdmin: boolean; isChefFiliere: boolean; isChefDept: boolean; isTeacher: boolean }
): ScopeTeamRef[] {
  if (opts.isAdmin) return allTeams;
  if (opts.isChefFiliere || opts.isChefDept) return allTeams;
  if (opts.isTeacher) return supervisedTeams;
  return [];
}

export function filterItemsByScopeTeams<T extends { team?: string; filiere?: string }>(
  items: T[],
  scopeTeams: ScopeTeamRef[],
  filterFiliere: string,
  filterTeam: string
): T[] {
  const scopeNames = scopeTeams.map((t) => normStr(t.name || ""));
  let result = items.filter((item) => scopeNames.includes(normStr(item.team || "")));
  if (filterFiliere !== "All") {
    result = result.filter((item) => normStr(item.filiere || "") === normStr(filterFiliere));
  }
  if (filterTeam !== "All") {
    result = result.filter((item) => normStr(item.team || "") === normStr(filterTeam));
  }
  return result;
}

function isAdminAuthor(announcement: { author?: string; author_role?: string }): boolean {
  const role = normStr(announcement.author_role || "");
  if (role === "admin" || role === "administrator") return true;
  const a = normStr(announcement.author || "");
  return a === "admin" || a === "administrator";
}

function myEncadrantName(ctx: AnnouncementVisibilityContext): string {
  return normStr(ctx.myTeam?.encadrant || ctx.myTeam?.supervisor || "");
}

function isEncadrantAuthor(author: string, allTeams: TeamRef[]): boolean {
  const authorNorm = normStr(author);
  return allTeams.some((t) => normStr(t.encadrant || t.supervisor || "") === authorNorm);
}

export function canSeeAnnouncement(
  announcement: {
    audience?: string;
    author?: string;
    author_role?: string;
  },
  ctx: AnnouncementVisibilityContext
): boolean {
  if (ctx.isAdmin) return true;

  const aud = normalizeAudience(announcement.audience || "All Users");
  const author = announcement.author || "";
  const authorNorm = normStr(author);
  const userNorm = normStr(ctx.userName);

  if (authorNorm && authorNorm === userNorm) return true;

  // All users can see announcements published by an admin.
  if (isAdminAuthor(announcement)) return true;

  if (ctx.isChefDept || ctx.isChefFiliere) {
    const scopeTeams = ctx.scopeTeams?.length ? ctx.scopeTeams : ctx.allTeams;
    if (announcementInTeamScope(announcement, scopeTeams, ctx.allTeams)) return true;
  }

  if (ctx.isStudent) {
    const encadrant = myEncadrantName(ctx);
    const myTeamName = normStr(ctx.myTeam?.name || "");

    if (aud === "My Teams") {
      return encadrant !== "" && authorNorm === encadrant;
    }
    if (myTeamName && aud === myTeamName) {
      return true;
    }
    // "All Users" or "Students" from an encadrant: show if it's their encadrant
    // OR if the student has no team yet (broadcast announcements should still reach them)
    if (aud === "All Users" || aud === "Students") {
      if (encadrant !== "" && authorNorm === encadrant) return true;
      if (!ctx.myTeam && isEncadrantAuthor(author, ctx.allTeams)) return true;
      return false;
    }
    return false;
  }

  if (ctx.isEncadrant) {
    if (authorNorm !== userNorm && isEncadrantAuthor(author, ctx.allTeams)) {
      return false;
    }
    if (aud === "All Users" || aud === "Students" || aud === "Teachers" || aud === "My Teams") {
      return authorNorm === userNorm;
    }
    const supervisedNames = ctx.supervisedTeams.map((t) => normStr(t.name || ""));
    return supervisedNames.includes(normStr(aud));
  }

  return false;
}

/** Admin, author, or Chef in scope may edit/delete an announcement. */
export function canManageAnnouncement(
  announcement: { audience?: string; author?: string },
  ctx: AnnouncementVisibilityContext
): boolean {
  if (ctx.isAdmin) return true;
  const authorNorm = normStr(announcement.author || "");
  const userNorm = normStr(ctx.userName);
  if (authorNorm && authorNorm === userNorm) return true;
  if (ctx.isChefDept || ctx.isChefFiliere) {
    const scopeTeams = ctx.scopeTeams?.length ? ctx.scopeTeams : ctx.allTeams;
    return announcementInTeamScope(announcement, scopeTeams, ctx.allTeams);
  }
  return false;
}

/** Filière filter: role-wide broadcasts only when "All"; team / My Teams scoped by filière. */
export function announcementMatchesFiliereFilter(
  announcement: { audience?: string; author?: string; author_role?: string },
  filterFiliere: string,
  teams: TeamRef[]
): boolean {
  if (filterFiliere === "All") return true;

  const nf = normStr(filterFiliere);
  const aud = normalizeAudience(announcement.audience || "");

  // Admin global broadcasts always pass the filière filter — they're for everyone
  if (GLOBAL_AUDIENCES.has(aud) && isAdminAuthor(announcement)) return true;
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
