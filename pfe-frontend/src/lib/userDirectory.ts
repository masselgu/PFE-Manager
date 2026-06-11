export type DirectoryUser = {
  id?: number;
  full_name: string;
  email: string;
  role: string;
  code_apogee: string;
  responsibilities: string[];
  filiere: string;
  filieres?: string[];
  department: string;
  is_active: boolean;
  avatarImg?: string | null;
  avatarColor?: string;
  bio?: string;
  phone?: string;
};

const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function isStudentRole(role: string | undefined): boolean {
  const r = (role || "").trim();
  return r === "Student";
}

export function getUserFilieres(u: { filiere?: string; filieres?: string[] }): string[] {
  const list: string[] = [];
  if (u.filiere) list.push(u.filiere);
  if (Array.isArray(u.filieres)) list.push(...u.filieres.filter(Boolean));
  return list;
}

export function userInSameFiliere(
  u: { filiere?: string; filieres?: string[] },
  targetFiliere: string
): boolean {
  if (!targetFiliere?.trim()) return false;
  const target = norm(targetFiliere);
  return getUserFilieres(u).some((f) => norm(f) === target);
}

/** Collect all filière names for the logged-in viewer (profile + optional team filières). */
export function resolveViewerFilieres(
  viewer?: {
    filiere?: string;
    filieres?: string[];
    name?: string;
  },
  teams: { filiere?: string; members?: string[] }[] = []
): string[] {
  const set = new Set<string>();
  const add = (f?: string) => {
    const t = (f || "").trim();
    if (t) set.add(t);
  };
  add(viewer?.filiere);
  (viewer?.filieres || []).forEach(add);

  const me = norm(viewer?.name || "");
  if (me) {
    for (const team of teams) {
      const members = Array.isArray(team.members) ? team.members : [];
      if (members.some((m) => norm(m) === me)) {
        add(team.filiere);
      }
    }
  }
  return [...set];
}

/** Students may only discover classmates in their own filière via search. */
export function filterDirectoryForStudentSearch(
  viewerFilieres: string | string[] | undefined,
  users: DirectoryUser[],
  viewerEmail?: string
): DirectoryUser[] {
  const filieres = Array.isArray(viewerFilieres)
    ? viewerFilieres.filter((f) => f?.trim())
    : viewerFilieres?.trim()
      ? [viewerFilieres.trim()]
      : [];
  if (filieres.length === 0) return [];

  const viewerEmailNorm = norm(viewerEmail || "");
  return users.filter((u) => {
    if (!u.is_active) return false;
    if (!isStudentRole(u.role)) return false;
    if (viewerEmailNorm && norm(u.email) === viewerEmailNorm) return false;
    return filieres.some((f) => userInSameFiliere(u, f));
  });
}

type ViewerContext = {
  role?: string;
  filiere?: string;
  filieres?: string[];
  email?: string;
  name?: string;
};

function whitelistFilieres(u: { filiere?: string; filieres?: string[] }): string[] {
  if (Array.isArray(u.filieres) && u.filieres.length > 0) return u.filieres.filter(Boolean);
  return u.filiere ? [u.filiere] : [];
}

function toDirectoryUser(
  partial: Partial<DirectoryUser> & { full_name: string }
): DirectoryUser {
  const filieres =
    Array.isArray(partial.filieres) && partial.filieres.length > 0
      ? partial.filieres.filter(Boolean)
      : partial.filiere
        ? [partial.filiere]
        : [];
  return {
    full_name: partial.full_name,
    email: partial.email || "",
    role: partial.role || "",
    code_apogee: partial.code_apogee || "",
    responsibilities: partial.responsibilities || [],
    filiere: partial.filiere || filieres[0] || "",
    filieres,
    department: partial.department || "",
    is_active: partial.is_active !== false,
    id: partial.id,
    avatarImg: partial.avatarImg ?? null,
    avatarColor: partial.avatarColor ?? "bg-chart-3",
    bio: partial.bio ?? "",
    phone: partial.phone ?? "",
  };
}

export async function loadUserDirectory(
  fetchFromApi: (endpoint: string) => Promise<unknown>,
  viewer?: ViewerContext
): Promise<DirectoryUser[]> {
  const [wl, us] = await Promise.all([
    fetchFromApi("/auth/whitelist/").catch(() => []),
    fetchFromApi("/auth/users/").catch(() => []),
  ]);

  const whitelist: any[] = Array.isArray(wl) ? wl : [];
  const users: any[] = Array.isArray(us) ? us : [];
  const byEmail = new Map<string, DirectoryUser>();
  const byName = new Map<string, DirectoryUser>();

  const register = (user: DirectoryUser) => {
    const emailKey = norm(user.email);
    if (emailKey) byEmail.set(emailKey, user);
    const nameKey = norm(user.full_name);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, user);
  };

  whitelist.forEach((u: any) => {
    const full_name = (u.full_name || "").trim();
    if (!full_name) return;
    register(
      toDirectoryUser({
        id: u.id,
        full_name,
        email: (u.email || "").trim(),
        role: u.role || "",
        code_apogee: u.code_apogee || "",
        responsibilities: u.responsibilities || [],
        filiere: u.filiere || whitelistFilieres(u)[0] || "",
        filieres: whitelistFilieres(u),
        department: u.department || "",
        is_active: u.is_active !== false,
      })
    );
  });

  users.forEach((u: any) => {
    const full_name = (u.name || u.username || "").trim();
    if (!full_name) return;
    const email = (u.email || "").trim();
    const existing = email ? byEmail.get(norm(email)) : byName.get(norm(full_name));
    const filieres = whitelistFilieres(u).length
      ? whitelistFilieres(u)
      : existing?.filieres?.length
        ? existing.filieres
        : u.filiere || existing?.filiere
          ? [u.filiere || existing?.filiere || ""]
          : [];
    register(
      toDirectoryUser({
        id: u.id ?? existing?.id,
        full_name,
        email: email || existing?.email || "",
        role: u.role || existing?.role || "",
        code_apogee: u.code_apogee || existing?.code_apogee || "",
        responsibilities: u.responsibilities || existing?.responsibilities || [],
        filiere: u.filiere || existing?.filiere || filieres[0] || "",
        filieres: filieres.filter(Boolean),
        department: u.department || existing?.department || "",
        is_active: u.is_active !== false,
        avatarImg: u.avatarImg ?? existing?.avatarImg ?? null,
        avatarColor: u.avatarColor ?? existing?.avatarColor ?? "bg-chart-3",
        bio: u.bio ?? existing?.bio ?? "",
        phone: u.phone ?? existing?.phone ?? "",
      })
    );
  });

  const merged = new Map<string, DirectoryUser>();
  [...byEmail.values(), ...byName.values()].forEach((u) => {
    const key = norm(u.full_name);
    if (!key) return;
    if (!merged.has(key)) merged.set(key, u);
  });

  let result = Array.from(merged.values());
  if (viewer && isStudentRole(viewer.role)) {
    result = filterDirectoryForStudentSearch(
      resolveViewerFilieres(viewer),
      result,
      viewer.email
    );
  }
  return result;
}

export function findUserByName(
  directory: DirectoryUser[],
  name: string
): DirectoryUser | undefined {
  const target = norm(name);
  if (!target) return undefined;

  const exact = directory.find((u) => norm(u.full_name) === target);
  if (exact) return exact;

  return directory.find(
    (u) =>
      norm(u.full_name).includes(target) ||
      target.includes(norm(u.full_name))
  );
}

/** Resolve a display name to a profile, with a minimal student stub if not in directory. */
export function resolveUserProfile(
  directory: DirectoryUser[],
  name: string,
  fallbackFiliere = ""
): DirectoryUser {
  const found = findUserByName(directory, name);
  if (found) return found;
  return toDirectoryUser({
    full_name: name.trim(),
    role: "Student",
    filiere: fallbackFiliere,
    is_active: true,
  });
}
