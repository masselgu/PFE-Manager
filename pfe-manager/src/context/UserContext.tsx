import { createContext, useContext, useState, type ReactNode } from "react";

export const AVATAR_COLORS = [
  "bg-chart-3", "bg-chart-4", "bg-success", "bg-warning", "bg-chart-1", "bg-chart-2",
];

type UserProfile = {
  name: string;
  email: string;
  phone: string;
  dept: string;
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
      // Recompute initials whenever name changes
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
