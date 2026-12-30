import { AuthContext } from './contexts';
import { useCallback, useEffect, useMemo, useState } from "react";
import { TOKEN_STORAGE_KEY, setUnauthorizedHandler } from "../api/axios";
import { fetchProfile, loginUser, registerUser } from "../api/authApi";



export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(Boolean(token));
  const [authError, setAuthError] = useState("");

  const clearSession = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    setToken(null);
    setUser(null);
  }, []);

  // Wire global 401 handler from Axios so expired/revoked tokens safely sign out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      setAuthError("Your session expired. Please sign in again.");
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const activeToken = token;
    if (!activeToken) {
      setUser(null);
      setToken(null);
      setIsLoading(false);
      return null;
    }

    setIsLoading(true);
    try {
      const data = await fetchProfile();
      const profileUser = data?.user || (data?.userId ? { id: data.userId } : null);
      setUser(profileUser);
      setToken(activeToken);
      setAuthError("");
      return profileUser;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 404) {
        clearSession();
      } else {
        // Keep token on transient network error so user isn't unexpectedly logged out when backend is offline.
        setAuthError("Unable to reach the BrainyBot server to verify your session.");
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [clearSession, token]);

  // Restore session on initial mount if a token exists.
  useEffect(() => {
    if (token) {
      refreshProfile();
    } else {
      setIsLoading(false);
    }
    // Run only once on mount for session restoration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (credentials) => {
    setAuthError("");
    const data = await loginUser(credentials);
    if (!data?.token || !data.user) {
      throw new Error("Incomplete login response.");
    }
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    } catch {
      throw new Error("Browser storage is required to sign in.");
    }
    setToken(data.token);
    setUser(data.user || null);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    setAuthError("");
    return registerUser(payload);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setAuthError("");
  }, [clearSession]);

  const applyProfile = useCallback(profile => {
    setUser(current => current && (current.id ?? current._id) === profile.id
      ? { ...current, name: profile.name, createdAt: profile.createdAt }
      : current);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      hasToken: Boolean(token),
      isLoading,
      authError,
      setAuthError,
      login,
      register,
      logout,
      refreshProfile,
      applyProfile,
    }),
    [token, user, isLoading, authError, login, register, logout, refreshProfile, applyProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
