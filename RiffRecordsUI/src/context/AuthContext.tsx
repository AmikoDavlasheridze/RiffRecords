import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  StoreApiError,
  clearStoredSession,
  readStoredSession,
  storeApi,
  writeStoredSession,
} from "../api/client";
import type { User } from "../types/models";
import { useToast } from "./ToastContext";

export type AuthModalMode = "login" | "register";

export interface OpenAuthModalOptions {
  reason?: string;
  onSuccess?: (user: User) => void;
}

interface AuthModalState {
  open: boolean;
  mode: AuthModalMode;
  reason: string;
}

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  modal: AuthModalState;
  openAuthModal: (mode?: AuthModalMode, options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
  setModalMode: (mode: AuthModalMode) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, username: string, password: string) => Promise<User>;
  logout: () => void;
  handleUnauthorized: () => void;
  notifyModalSuccess: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<User | null>(() => readStoredSession()?.user ?? null);
  const [modal, setModal] = useState<AuthModalState>({
    open: false,
    mode: "login",
    reason: "",
  });
  const onSuccessRef = useRef<((user: User) => void) | null>(null);

  const handleUnauthorized = useCallback(() => {
    clearStoredSession();
    setUser(null);
  }, []);

  // Verify existing stored token on initial app mount
  useEffect(() => {
    const existing = readStoredSession();
    if (!existing) return;

    let cancelled = false;
    storeApi
      .getMe(handleUnauthorized)
      .then((me) => {
        if (cancelled) return;
        if (!me) {
          clearStoredSession();
          setUser(null);
          return;
        }
        const refreshed: User = {
          id: me.id,
          email: me.email,
          username: me.username,
          role: me.role,
        };
        writeStoredSession({ token: existing.token, user: refreshed });
        setUser(refreshed);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof StoreApiError && err.status === 401) {
          clearStoredSession();
          setUser(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [handleUnauthorized]);

  // Sync auth across tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "riffrecords_customer_session") {
        setUser(readStoredSession()?.user ?? null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await storeApi.login(email, password);
    if (!res?.accessToken) {
      throw new StoreApiError(500, "Unexpected login response from server.");
    }
    const nextUser: User = {
      id: res.id,
      email: res.email,
      username: res.username,
      role: res.role,
    };
    writeStoredSession({ token: res.accessToken, user: nextUser });
    setUser(nextUser);
    return nextUser;
  }, []);

  const register = useCallback(
    async (email: string, username: string, password: string): Promise<User> => {
      await storeApi.register(email, username, password);
      // Registration returns UserDto without a token, so sign the new user in immediately.
      return login(email, password);
    },
    [login]
  );

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
    showToast("Signed out.", "info");
  }, [showToast]);

  const openAuthModal = useCallback(
    (mode: AuthModalMode = "login", options: OpenAuthModalOptions = {}) => {
      onSuccessRef.current = options.onSuccess ?? null;
      setModal({
        open: true,
        mode,
        reason: options.reason ?? "",
      });
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    onSuccessRef.current = null;
    setModal((prev) => ({ ...prev, open: false, reason: "" }));
  }, []);

  const setModalMode = useCallback((mode: AuthModalMode) => {
    setModal((prev) => ({ ...prev, mode }));
  }, []);

  const notifyModalSuccess = useCallback((authenticatedUser: User) => {
    const cb = onSuccessRef.current;
    onSuccessRef.current = null;
    setModal((prev) => ({ ...prev, open: false, reason: "" }));
    cb?.(authenticatedUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && readStoredSession()),
        modal,
        openAuthModal,
        closeAuthModal,
        setModalMode,
        login,
        register,
        logout,
        handleUnauthorized,
        notifyModalSuccess,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
