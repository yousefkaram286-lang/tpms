// ============================================================
// TPMS — AuthService (LocalStorage mock authentication)
// ============================================================
import { Injectable, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, from } from 'rxjs';
import { User, LoginCredentials, LoginResponse, AuthSession } from '../models/user.model';
import { MOCK_CREDENTIALS, MOCK_USERS } from '../constants/mock-users';
import {
  AUTH_STORAGE_KEY,
  REMEMBER_ME_KEY,
  PROFILE_STORAGE_KEY,
  CREDENTIALS_STORAGE_KEY,
  SESSION_DURATION_MS,
  SESSION_REMEMBER_MS,
} from '../constants/app.constants';

// Shape of what we store in tpms_profile_overrides
interface ProfileOverride {
  userId: string;
  displayName: string;
  username: string;
}

// Shape of what we store in tpms_credential_overrides
interface CredentialOverride {
  userId: string;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  // Signals for reactive state
  private _currentUser = signal<User | null>(null);
  private _isLoading  = signal<boolean>(false);

  // Public computed reads
  readonly currentUser    = this._currentUser.asReadonly();
  readonly isLoading      = this._isLoading.asReadonly();
  readonly isAuthenticated = computed(() => this._currentUser() !== null);
  readonly isAdmin        = computed(() => this._currentUser()?.role === 'Admin');
  readonly userRole       = computed(() => this._currentUser()?.role ?? null);

  constructor(private router: Router) {
    // Apply persisted overrides to mock arrays BEFORE restoring session
    // so that the user object we load already reflects saved changes.
    this._applyPersistedOverrides();
    this._restoreSession();
  }

  // ── Login ──────────────────────────────────────────────────
  login(credentials: LoginCredentials): Promise<LoginResponse> {
    this._isLoading.set(true);

    return new Promise((resolve) => {
      // Simulate network delay
      setTimeout(() => {
        const match = MOCK_CREDENTIALS.find(
          (c) =>
            c.username === credentials.username.trim() &&
            c.password === credentials.password,
        );

        if (!match) {
          this._isLoading.set(false);
          resolve({ success: false, error: 'Invalid username or password.' });
          return;
        }

        const user = MOCK_USERS.find((u) => u.id === match.userId)!;
        const token = this._generateToken(user.id);
        const duration = credentials.rememberMe ? SESSION_REMEMBER_MS : SESSION_DURATION_MS;

        const session: AuthSession = {
          user,
          token,
          expiresAt: Date.now() + duration,
        };

        this._persistSession(session, credentials.rememberMe ?? false);
        this._currentUser.set(user);
        this._isLoading.set(false);

        resolve({ success: true, user, token });
      }, 800); // 800ms fake delay
    });
  }

  login$(credentials: LoginCredentials): Observable<LoginResponse> {
    return from(this.login(credentials));
  }

  // ── Logout ─────────────────────────────────────────────────
  logout(): void {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(REMEMBER_ME_KEY);
    this._currentUser.set(null);
    this.router.navigate(['/login']);
  }

  // ── Restore session from storage ───────────────────────────
  private _restoreSession(): void {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return;

      const session: AuthSession = JSON.parse(raw);

      if (session.expiresAt < Date.now()) {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return;
      }

      // Load from the (already overridden) mock store so the user object
      // reflects the persisted displayName/username from _applyPersistedOverrides.
      const user = MOCK_USERS.find((u) => u.id === session.user.id);
      if (user) {
        this._currentUser.set(user);
        // Keep the session's stored user in sync so next restore is also correct.
        session.user = user;
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
      }
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }

  // ── Apply persisted overrides to mock arrays on boot ───────
  // Patches MOCK_USERS and MOCK_CREDENTIALS from localStorage before
  // any session is restored, so in-memory data matches what the user saved.
  private _applyPersistedOverrides(): void {
    try {
      // Profile overrides (displayName, username)
      const profileRaw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (profileRaw) {
        const overrides: ProfileOverride[] = JSON.parse(profileRaw);
        for (const override of overrides) {
          const user = MOCK_USERS.find(u => u.id === override.userId);
          if (user) {
            user.displayName = override.displayName;
            user.username = override.username;
          }
          const creds = MOCK_CREDENTIALS.find(c => c.userId === override.userId);
          if (creds) {
            creds.username = override.username;
          }
        }
      }

      // Password overrides
      const credRaw = localStorage.getItem(CREDENTIALS_STORAGE_KEY);
      if (credRaw) {
        const overrides: CredentialOverride[] = JSON.parse(credRaw);
        for (const override of overrides) {
          const creds = MOCK_CREDENTIALS.find(c => c.userId === override.userId);
          if (creds) {
            creds.password = override.password;
          }
        }
      }
    } catch {
      // If stored data is corrupt, clear overrides so app still starts cleanly.
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      localStorage.removeItem(CREDENTIALS_STORAGE_KEY);
    }
  }

  // ── Storage helpers ─────────────────────────────────────────
  private _persistSession(session: AuthSession, remember: boolean): void {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    if (remember) {
      localStorage.setItem(REMEMBER_ME_KEY, 'true');
    }
  }

  private _persistProfileOverride(userId: string, displayName: string, username: string): void {
    let overrides: ProfileOverride[] = [];
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) overrides = JSON.parse(raw);
    } catch { overrides = []; }

    const idx = overrides.findIndex(o => o.userId === userId);
    if (idx >= 0) {
      overrides[idx] = { userId, displayName, username };
    } else {
      overrides.push({ userId, displayName, username });
    }
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(overrides));
  }

  private _persistCredentialOverride(userId: string, password: string): void {
    let overrides: CredentialOverride[] = [];
    try {
      const raw = localStorage.getItem(CREDENTIALS_STORAGE_KEY);
      if (raw) overrides = JSON.parse(raw);
    } catch { overrides = []; }

    const idx = overrides.findIndex(o => o.userId === userId);
    if (idx >= 0) {
      overrides[idx] = { userId, password };
    } else {
      overrides.push({ userId, password });
    }
    localStorage.setItem(CREDENTIALS_STORAGE_KEY, JSON.stringify(overrides));
  }

  private _generateToken(userId: string): string {
    return btoa(`${userId}:${Date.now()}:${Math.random().toString(36).slice(2)}`);
  }

  /** Check if the current user has a specific role */
  hasRole(role: 'Admin' | 'User'): boolean {
    return this.userRole() === role;
  }

  /** Check if a route is accessible by the current user role */
  canAccessRoute(allowedRoles: ('Admin' | 'User')[]): boolean {
    const role = this.userRole();
    if (!role) return false;
    return allowedRoles.includes(role);
  }

  // ── Profile Updates ────────────────────────────────────────
  updateProfile(data: { displayName: string; username: string }): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const currentUser = this._currentUser();
        if (!currentUser) {
          return resolve({ success: false, error: 'No user logged in.' });
        }

        // 1. Update in-memory mock store
        const userInStore = MOCK_USERS.find(u => u.id === currentUser.id);
        if (userInStore) {
          userInStore.displayName = data.displayName;
          userInStore.username = data.username;
        }

        // 2. Update credentials username
        const creds = MOCK_CREDENTIALS.find(c => c.userId === currentUser.id);
        if (creds) {
          creds.username = data.username;
        }

        // 3. Update the reactive signal so UI updates immediately everywhere
        const updatedUser = { ...currentUser, displayName: data.displayName, username: data.username };
        this._currentUser.set(updatedUser);

        // 4a. Keep the session object in sync (for next app boot via _restoreSession)
        const raw = localStorage.getItem(AUTH_STORAGE_KEY);
        if (raw) {
          try {
            const session: AuthSession = JSON.parse(raw);
            session.user = updatedUser;
            localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
          } catch { /* ignore */ }
        }

        // 4b. Write to dedicated override key (survives session expiry / re-login)
        this._persistProfileOverride(currentUser.id, data.displayName, data.username);

        resolve({ success: true });
      }, 500);
    });
  }

  updatePassword(currentPass: string, newPass: string): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const currentUser = this._currentUser();
        if (!currentUser) {
          return resolve({ success: false, error: 'No user logged in.' });
        }

        const creds = MOCK_CREDENTIALS.find(c => c.userId === currentUser.id);
        if (!creds || creds.password !== currentPass) {
          return resolve({ success: false, error: 'Incorrect current password.' });
        }

        // 1. Update in-memory mock store
        creds.password = newPass;

        // 2. Persist to dedicated override key so it survives page refresh
        this._persistCredentialOverride(currentUser.id, newPass);

        resolve({ success: true });
      }, 500);
    });
  }

  // ── Password Reset (Forgot Password) ───────────────────────
  /** Step 1: look up a user by email. Returns userId on success. */
  lookupEmailForReset(email: string): Promise<{ success: boolean; userId?: string; error?: string }> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const user = MOCK_USERS.find(u => u.email?.toLowerCase() === email.trim().toLowerCase());
        if (!user) {
          return resolve({ success: false, error: 'No account found with that email address.' });
        }
        resolve({ success: true, userId: user.id });
      }, 600);
    });
  }

  /** Step 2: set a new password for a userId obtained from lookupEmailForReset. */
  resetPassword(userId: string, newPass: string): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const creds = MOCK_CREDENTIALS.find(c => c.userId === userId);
        if (!creds) {
          return resolve({ success: false, error: 'User not found.' });
        }

        // 1. Update in-memory mock store
        creds.password = newPass;

        // 2. Persist so it survives page refresh (same mechanism as updatePassword)
        this._persistCredentialOverride(userId, newPass);

        resolve({ success: true });
      }, 600);
    });
  }
}
