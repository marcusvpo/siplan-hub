import { createContext } from "react";
import { Session, User } from "@supabase/supabase-js";

export type UserRole = string | null;

export interface Permission {
  resource: string;
  action: string;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  fullName: string | null;
  role: UserRole;
  team: string | null;
  teams: string[];
  permissions: Permission[];
  permissionsLoaded: boolean;
  loading: boolean;
  authError: string | null;
  retryAuth: () => Promise<void>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  hasPermission: (resource: string, action: string) => boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
