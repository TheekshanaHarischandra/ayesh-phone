import React, { createContext, useContext, useState, useEffect } from 'react';
import { Profile, UserRole } from '../types/database';
import { dataStore } from '../lib/dataStore';
import { initialProfiles } from '../lib/mockData';
import { hashPassword } from '../lib/crypto';

interface AuthContextType {
  user: Profile | null;
  role: UserRole;
  loading: boolean;
  authError: string | null;
  isOwner: boolean;
  isStaff: boolean;
  isTechnician: boolean;
  switchUser: (profileId: string) => void;
  switchRole: (role: UserRole) => void;
  loginWithEmail: (email: string, password?: string) => Promise<boolean>;
  logout: () => void;
  allProfiles: Profile[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ACTIVE_USER_STORAGE_KEY = 'ayesh_pos_active_user_id';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profiles, setProfiles] = useState<Profile[]>(dataStore.profiles);

  // Restore a saved session only; otherwise the login screen is shown
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    try {
      const savedId = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      return dataStore.profiles.find((p) => p.id === savedId && p.active) || null;
    } catch {
      return null;
    }
  });

  // Keep saved session synchronized
  useEffect(() => {
    try {
      if (currentUser?.id) {
        localStorage.setItem(ACTIVE_USER_STORAGE_KEY, currentUser.id);
      } else {
        localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
      }
    } catch (e) {
      console.error('Failed to persist auth state', e);
    }
  }, [currentUser]);

  useEffect(() => {
    const unsub = dataStore.subscribe(() => {
      setProfiles([...dataStore.profiles]);
      if (currentUser) {
        const updated = dataStore.profiles.find((p) => p.id === currentUser.id);
        if (updated) setCurrentUser(updated);
      }
    });
    return unsub;
  }, [currentUser]);

  const switchUser = (profileId: string) => {
    const found = profiles.find((p) => p.id === profileId);
    if (found) {
      setCurrentUser(found);
    }
  };

  const switchRole = (newRole: UserRole) => {
    const found = profiles.find((p) => p.role === newRole && p.active);
    if (found) {
      setCurrentUser(found);
    } else {
      setCurrentUser({
        id: `p-${newRole}-default`,
        email: `${newRole}@aheshphones.com`,
        full_name: newRole === 'owner' ? 'Admin' : newRole === 'staff' ? 'Staff' : 'Technician',
        role: newRole,
        active: true,
      });
    }
  };

  const loginWithEmail = async (email: string, password?: string): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    // Local profile login (with fallback to initialProfiles so default logins always work)
    const found =
      profiles.find((p) => p.email.toLowerCase() === cleanEmail) ||
      initialProfiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!found || !found.active) return false;

    if (password) {
      const hashed = await hashPassword(password);
      if (found.password_hash) {
        if (found.password_hash !== hashed) return false;
      } else {
        const expectedDefault =
          found.role === 'owner'
            ? 'Ahesh2315@'
            : found.role === 'technician'
            ? 'Gihan1234'
            : 'Ahesh1234';
        if (password !== expectedDefault) {
          return false;
        }
        found.password_hash = hashed;
        (dataStore as any).persistAll?.();
      }
    } else {
      if (found.password_hash) return false;
    }

    setCurrentUser(found);
    return true;
  };

  const logout = () => {
    try {
      localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
    } catch {}
    setCurrentUser(null);
  };

  const role: UserRole = currentUser?.role || 'staff';
  const isOwner = role === 'owner';
  const isStaff = role === 'staff';
  const isTechnician = role === 'technician';

  return (
    <AuthContext.Provider
      value={{
        user: currentUser,
        role,
        loading: false,
        authError: null,
        isOwner,
        isStaff,
        isTechnician,
        switchUser,
        switchRole,
        loginWithEmail,
        logout,
        allProfiles: profiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

