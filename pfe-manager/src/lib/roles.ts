/** Shared role checks — backend may use Admin or Administrator, Teacher or Encadrant. */

export function isAdminRole(role?: string): boolean {
  const r = (role || "").trim();
  return r === "Admin" || r === "Administrator";
}

/** Every teacher is an encadrant (PFE supervisor). Legacy role "Encadrant" is treated the same. */
export function isTeacherRole(role?: string): boolean {
  const r = (role || "").trim();
  return r === "Teacher" || r === "Encadrant";
}

/** Alias — all teachers supervise teams. */
export function isEncadrantRole(role?: string): boolean {
  return isTeacherRole(role);
}

export function isStudentRole(role?: string): boolean {
  return (role || "").trim() === "Student";
}

/** Extra duties on top of teacher (encadrant is implicit). */
export const TEACHER_EXTRA_RESPONSIBILITIES = ["Chef_Filiere", "Chef_Departement"] as const;

/** Hide legacy "Encadrant" flag — role Teacher already means encadrant. */
export function displayResponsibilities(responsibilities?: string[]): string[] {
  return (responsibilities || []).filter((r) => r !== "Encadrant");
}

export function hasChefFiliere(responsibilities?: string[]): boolean {
  return (responsibilities || []).includes("Chef_Filiere");
}

export function hasChefDepartement(responsibilities?: string[]): boolean {
  return (responsibilities || []).includes("Chef_Departement");
}

export const RESPONSIBILITY_LABELS: Record<string, string> = {
  Chef_Filiere: "Chef de Filière",
  Chef_Departement: "Chef de Département",
};
