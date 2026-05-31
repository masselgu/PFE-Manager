import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { fetchFromApi } from "@/api";

export const AVATAR_COLORS = [
  "bg-chart-3", "bg-chart-4", "bg-success", "bg-warning", "bg-chart-1", "bg-chart-2",
];

type UserProfile = {
  id?: number;
  name: string;
  email: string;
  phone: string;
  dept: string;
  filiere?: string;
  filieres?: string[];
  anneeUniversitaire?: string;
  role: string;
  bio: string;
  avatarColor: string;
  avatarImg: string | null;
  initials: string;
  responsibilities: string[];
  code_apogee: string;
};

type UserContextType = {
  profile: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  updateProfile: (partial: Partial<UserProfile>) => void;
  login: (token: string, profile: UserProfile) => void;
  logout: () => void;
  avatarColors: string[];
};

const TOKEN_KEY = "pfe_token";
const PROFILE_KEY = "pfe_profile";

/** Write to localStorage */
function saveProfile(p: UserProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {/* storage full – ignore */}
}

const UserContext = createContext<UserContextType>({
  profile: null,
  token: null,
  isAuthenticated: false,
  updateProfile: () => {},
  login: () => {},
  logout: () => {},
  avatarColors: AVATAR_COLORS,
});

export function UserProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  });
  
  const [profile, setProfileState] = useState<UserProfile | null>(() => {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) return JSON.parse(raw);
    } catch { }
    return null;
  });

  const isAuthenticated = !!token && !!profile;

  const updateProfile = (partial: Partial<UserProfile>) => {
    setProfileState((prev) => {
      if (!prev) return null;
      const next = { ...prev, ...partial };
      if (partial.name !== undefined) {
        next.initials = partial.name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
      }
      saveProfile(next);
      return next;
    });
  };

  useEffect(() => {
    if (!token || !profile) return;
    fetchFromApi("/auth/me/")
      .then((me: any) => {
        if (!me?.name) return;
        const nameParts = (me.name || "").split(" ");
        const initials = nameParts.map((p: string) => p[0]).join("").slice(0, 2).toUpperCase();
        updateProfile({
          id: typeof me.id === "number" ? me.id : profile.id,
          name: me.name,
          email: me.email || profile.email,
          phone: me.phone || profile.phone,
          dept: me.dept || profile.dept,
          filiere: me.filiere || profile.filiere,
          filieres: Array.isArray(me.filieres) ? me.filieres : profile.filieres,
          anneeUniversitaire: me.anneeUniversitaire || profile.anneeUniversitaire,
          role: me.role || profile.role,
          bio: me.bio ?? profile.bio,
          avatarColor: me.avatarColor || profile.avatarColor,
          avatarImg: me.avatarImg ?? profile.avatarImg,
          code_apogee: me.code_apogee || profile.code_apogee,
          responsibilities: me.responsibilities || profile.responsibilities,
          initials,
        });
      })
      .catch(() => {});
  }, [token]);

  const login = (newToken: string, userProfile: UserProfile) => {
    setToken(newToken);
    setProfileState(userProfile);
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
      localStorage.setItem(PROFILE_KEY, JSON.stringify(userProfile));
    } catch { }
  };

  const logout = () => {
    setToken(null);
    setProfileState(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(PROFILE_KEY);
    } catch { }
  };

  return (
    <UserContext.Provider value={{ profile, token, isAuthenticated, updateProfile, login, logout, avatarColors: AVATAR_COLORS }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}
