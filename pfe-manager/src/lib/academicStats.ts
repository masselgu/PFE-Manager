import { fetchFromApi, asApiList } from "@/api";
import {
  getUserFilieres,
  loadUserDirectory,
  userInSameFiliere,
  type DirectoryUser,
} from "@/lib/userDirectory";
import { isTeacherRole } from "@/lib/roles";

export const PFE_DATA_UPDATED_EVENT = "pfe-data-updated";

export function notifyAcademicDataUpdated() {
  window.dispatchEvent(new CustomEvent(PFE_DATA_UPDATED_EVENT));
}

export const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export type FiliereRow = {
  id: number;
  name: string;
  code: string;
  department: string;
  [key: string]: unknown;
};

export type TeamRow = {
  id?: number;
  name: string;
  filiere?: string;
  [key: string]: unknown;
};

export type TopicRow = {
  id?: number;
  filiere?: string;
  status?: string;
  [key: string]: unknown;
};

export type AcademicSnapshot = {
  filieres: FiliereRow[];
  teams: TeamRow[];
  topics: TopicRow[];
  users: DirectoryUser[];
};

export async function loadAcademicSnapshot(): Promise<AcademicSnapshot> {
  const [filieres, teams, topics, users] = await Promise.all([
    fetchFromApi("/filieres/")
      .then((d) => asApiList<FiliereRow>(d))
      .catch(() => []),
    fetchFromApi("/teams/")
      .then((d) => asApiList<TeamRow>(d))
      .catch(() => []),
    fetchFromApi("/topics/")
      .then((d) => asApiList<TopicRow>(d))
      .catch(() => []),
    loadUserDirectory(fetchFromApi),
  ]);
  return { filieres, teams, topics, users };
}

export function filieresForDepartment(filieres: FiliereRow[], deptName: string) {
  return filieres.filter((f) => normStr(f.department) === normStr(deptName));
}

export function countTeachersInFiliere(users: DirectoryUser[], filiereName: string): number {
  return users.filter(
    (u) => u.is_active !== false && isTeacherRole(u.role) && userInSameFiliere(u, filiereName)
  ).length;
}

export function countTeachersInDepartment(
  users: DirectoryUser[],
  filieres: FiliereRow[],
  deptName: string
): number {
  const deptFiliereNames = filieresForDepartment(filieres, deptName).map((f) => f.name);
  return users.filter((u) => {
    if (u.is_active === false || !isTeacherRole(u.role)) return false;
    if (normStr(u.department) === normStr(deptName)) return true;
    return getUserFilieres(u).some((f) =>
      deptFiliereNames.some((df) => normStr(df) === normStr(f))
    );
  }).length;
}

export function teamsInFiliere(teams: TeamRow[], filiereName: string) {
  return teams.filter((t) => normStr(t.filiere || "") === normStr(filiereName));
}

export function teamsInDepartment(teams: TeamRow[], filieres: FiliereRow[], deptName: string) {
  const deptFiliereNames = new Set(
    filieresForDepartment(filieres, deptName).map((f) => normStr(f.name))
  );
  return teams.filter((t) => deptFiliereNames.has(normStr(t.filiere || "")));
}

export function topicsInFiliere(topics: TopicRow[], filiereName: string) {
  return topics.filter((t) => normStr(t.filiere || "") === normStr(filiereName));
}

export function approvedTopicCount(topics: TopicRow[]) {
  return topics.filter((t) => t.status === "Approved" || t.status === "Accepted").length;
}
