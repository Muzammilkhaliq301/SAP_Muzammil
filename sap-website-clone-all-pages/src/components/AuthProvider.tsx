"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  AUTH_STORAGE_KEYS,
  clearAccount,
  readAccount,
  saveAccount,
  type SapAccount,
} from "@/lib/auth";

type AuthContextValue = {
  account: SapAccount | null;
  ready: boolean;
  signIn: (account: SapAccount) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_EVENT = "sap-auth-change";

let cachedRaw = "";
let cachedAccount: SapAccount | null = null;

function subscribe(listener: () => void) {
  window.addEventListener(AUTH_EVENT, listener);
  return () => window.removeEventListener(AUTH_EVENT, listener);
}

function getSnapshot() {
  if (typeof window === "undefined") return null;
  try {
    const raw = `${window.localStorage.getItem(AUTH_STORAGE_KEYS.account)}|${window.localStorage.getItem(
      AUTH_STORAGE_KEYS.legacyEmail
    )}`;
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedAccount = readAccount();
    }
    return cachedAccount;
  } catch {
    return null;
  }
}

function getServerSnapshot() {
  return null;
}

function notifyAuthChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const account = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const signIn = useCallback((nextAccount: SapAccount) => {
    saveAccount(nextAccount);
    notifyAuthChange();
  }, []);

  const signOut = useCallback(() => {
    clearAccount();
    notifyAuthChange();
  }, []);

  const value = useMemo(
    () => ({ account, ready: true, signIn, signOut }),
    [account, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
