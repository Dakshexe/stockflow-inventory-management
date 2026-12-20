import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/auth.js';
import { session, onSessionReset } from '../api/client.js';
import { client } from '../hooks/data.js';
const Context = createContext(null);
export const useAuth = () => useContext(Context);
export function SessionProvider({ children }) {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true,
      version = 0;
    const restore = async () => {
      const v = ++version;
      setLoading(true);
      try {
        const r = await authApi.restore();
        if (active && v === version) setUser(r.data);
      } catch {
        if (active && v === version) setUser(null);
      } finally {
        if (active && v === version) setLoading(false);
      }
    };
    const off = onSessionReset(() => {
      version++;
      client.clear();
      setUser(null);
      setLoading(false);
    });
    const sync = (e) => {
      if (
        e.key === 'stockflow.session' &&
        localStorage.getItem(e.key) === e.newValue
      ) {
        session.external();
        if (e.newValue?.startsWith('in:')) restore();
      }
    };
    window.addEventListener('storage', sync);
    restore();
    return () => {
      active = false;
      off();
      window.removeEventListener('storage', sync);
    };
  }, []);
  async function login(v) {
    const r = await authApi.login(v);
    setUser(r.data);
  }
  return (
    <Context.Provider
      value={{
        user,
        loading,
        login,
        logout: authApi.logout,
        canWrite: !!user && user.role !== 'VIEWER',
      }}
    >
      {children}
    </Context.Provider>
  );
}
