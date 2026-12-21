import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type PropsWithChildren,
} from 'react';
import * as Network from 'expo-network';
import {
  FunctionsHttpError,
  type User as SupabaseUser,
} from '@supabase/supabase-js';

import { getPendingSyncCount, setActiveBusinessId } from '@/lib/local-database';
import { syncProductCatalog } from '@/lib/product-sync';
import {
  getSupabase,
  getSupabaseConfigurationError,
} from '@/lib/supabase';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MobileUser = {
  id: string;
  email: string;
  username: string;
  fullName: string;
  businessName: string;
  location: string;
  role: 'admin' | 'agent';
  adminId: string | null;
  businessId: string;
};

type AuthContextValue = {
  user: MobileUser | null;
  isLoading: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  catalogRevision: number;
  syncMessage: string;
  authError: string | null;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (input: {
    fullName: string;
    businessName: string;
    username: string;
    location: string;
    email: string;
    password: string;
    operationPeriodMode: 'weeks' | 'months';
    revenueTarget: number;
  }) => Promise<{ confirmationRequired: boolean }>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerificationCode: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function getAuthErrorMessage(caught: unknown, fallback: string): string {
  const message = caught instanceof Error
    ? caught.message
    : typeof caught === 'string'
      ? caught
      : '';
  if (!message) return fallback;

  const normalized = message.toLowerCase();
  if (/invalid username or password.*email is not confirmed/.test(normalized)) {
    return 'We could not sign you in. Check your username and password. If your email is not confirmed, choose “I need to confirm my email” and enter the latest code.';
  }
  if (/invalid username or password/.test(normalized)) {
    return 'Username or password is incorrect. Check your details and try again.';
  }
  if (/invalid password|incorrect password|password is incorrect/.test(normalized)) {
    return 'Password is incorrect. Check it and try again.';
  }
  if (/email.*not confirmed|not confirmed.*email|email.*confirm/.test(normalized)) {
    return 'Your email is not confirmed yet. Choose “I need to confirm my email” and enter the six-digit code sent to your inbox.';
  }
  if (/user not found|account not found|no account.*found/.test(normalized)) {
    return 'We could not find an account with those details. Check the username or email and try again.';
  }
  if (/invalid.*username|username.*invalid/.test(normalized)) {
    return 'Username must be 3–30 characters, start with a letter or number, and contain only letters, numbers, ".", "_" or "-".';
  }
  if (/username.*(already|taken|exists)|duplicate key.*username|profiles_username_key/.test(normalized)) {
    return 'That username is already in use. Choose a different username.';
  }
  if (/already registered|user already exists|email.*already/.test(normalized)) {
    return 'An account with this email already exists. Sign in or confirm the existing account.';
  }
  if (/invalid email|email.*invalid/.test(normalized)) {
    return 'Enter a valid email address.';
  }
  if (/password.*(weak|short|at least|minimum|length)|weak password/.test(normalized)) {
    return 'Choose a stronger password with at least 8 characters.';
  }
  if (/invalid.*(otp|token)|otp.*expired|token.*expired|code.*(expired|invalid)/.test(normalized)) {
    return 'That confirmation code is invalid or has expired. Request a new code and try again.';
  }
  if (/rate limit|too many requests/.test(normalized)) {
    return 'Too many attempts. Wait a few minutes, then try again.';
  }
  if (/failed to send a request|network|fetch|connection/.test(normalized)) {
    return 'Could not reach the authentication service. Check your internet connection and try again.';
  }
  if (/invalid request body/.test(normalized)) {
    return 'Some sign-in details are missing or invalid. Check the fields and try again.';
  }
  if (/unable to sign in right now|authentication service is not configured/.test(normalized)) {
    return 'The authentication service is temporarily unavailable. Try again shortly.';
  }
  if (/edge function returned|relay error invoking the edge function/.test(normalized)) {
    return 'The sign-in service returned an unexpected response. Try again shortly.';
  }
  if (/database error saving new user/.test(normalized)) {
    return 'We could not finish creating the account. The username may already be in use; check it and try again. If the problem continues, contact support.';
  }
  return message;
}

function mapSupabaseUser(authUser: SupabaseUser): MobileUser {
  const userMetadata = authUser.user_metadata ?? {};
  const appMetadata = authUser.app_metadata ?? {};
  const role = appMetadata.account_role === 'agent' ? 'agent' : 'admin';
  const adminId = role === 'agent' && typeof appMetadata.admin_id === 'string'
    ? appMetadata.admin_id
    : null;
  const businessId = adminId ?? authUser.id;

  if (!UUID_PATTERN.test(businessId)) {
    throw new Error('This account is missing a valid business ID. Ask the administrator to check the agent account.');
  }

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    username: typeof userMetadata.username === 'string'
      ? userMetadata.username
      : (authUser.email ?? '').split('@')[0],
    fullName: typeof userMetadata.full_name === 'string' ? userMetadata.full_name : '',
    businessName: typeof userMetadata.business_name === 'string' ? userMetadata.business_name : '',
    location: typeof userMetadata.location === 'string' ? userMetadata.location : '',
    role,
    adminId,
    businessId,
  };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [configurationError] = useState(getSupabaseConfigurationError);
  const [isLoading, setIsLoading] = useState(configurationError === null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [syncMessage, setSyncMessage] = useState('');
  const [authError, setAuthError] = useState<string | null>(configurationError);
  const activeSyncCount = useRef(0);
  const activeBusinessId = useRef<string | null>(null);

  const acceptSupabaseUser = useCallback((authUser: SupabaseUser) => {
    const mobileUser = mapSupabaseUser(authUser);
    setActiveBusinessId(mobileUser.businessId);
    activeBusinessId.current = mobileUser.businessId;
    setUser(mobileUser);
    setAuthError(null);
  }, []);

  useEffect(() => {
    if (configurationError) return;
    let active = true;
    const supabase = getSupabase();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        try {
          acceptSupabaseUser(session.user);
        } catch (caught) {
          setAuthError(messageFrom(caught, 'Could not load this account.'));
          setUser(null);
          setActiveBusinessId(null);
        }
      } else {
        activeBusinessId.current = null;
        setUser(null);
        setActiveBusinessId(null);
        setPendingSyncCount(0);
        setSyncMessage('');
      }
      setIsLoading(false);
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        if (data.session?.user) acceptSupabaseUser(data.session.user);
        else {
          setUser(null);
          setActiveBusinessId(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) setAuthError(messageFrom(caught, 'Could not restore the saved sign-in session.'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [acceptSupabaseUser, configurationError]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    const businessId = user.businessId;
    activeSyncCount.current += 1;
    setIsSyncing(true);
    setSyncMessage('Syncing business data…');

    try {
      const network = await Network.getNetworkStateAsync();
      if (network.isConnected === false || network.isInternetReachable === false) {
        const pending = await getPendingSyncCount(businessId);
        if (activeBusinessId.current === businessId) {
          setPendingSyncCount(pending);
          setSyncMessage('Offline. Local changes are saved and will retry when connected.');
        }
        return;
      }

      const result = await syncProductCatalog(businessId);
      if (activeBusinessId.current === businessId) {
        setPendingSyncCount(result.pendingCount);
        setCatalogRevision((revision) => revision + 1);
        setSyncMessage(
          result.error ??
            (result.pendingCount > 0
              ? `${result.pendingCount} local change${result.pendingCount === 1 ? '' : 's'} still waiting to sync.`
              : 'Business data is up to date.'),
        );
      }
    } catch (caught) {
      const pending = await getPendingSyncCount(businessId).catch(() => 0);
      if (activeBusinessId.current === businessId) {
        setPendingSyncCount(pending);
        setSyncMessage(messageFrom(caught, 'Could not sync business data.'));
      }
    } finally {
      activeSyncCount.current -= 1;
      setIsSyncing(activeSyncCount.current > 0);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Network.getNetworkStateAsync().then((state) => {
      if (active && state.isConnected && state.isInternetReachable !== false) {
        void syncNow();
      }
    }).catch((caught: unknown) => {
      if (active) setSyncMessage(messageFrom(caught, 'Could not check the network connection.'));
    });
    const subscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false && user) {
        void syncNow();
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [syncNow, user]);

  const signIn = useCallback(async (username: string, password: string) => {
    const normalizedUsername = username.trim().toLowerCase();
    if (!normalizedUsername || !password) throw new Error('Enter your username and password.');
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(normalizedUsername)) {
      throw new Error('Username must be 3–30 characters, start with a letter or number, and contain only letters, numbers, ".", "_" or "-".');
    }
    setAuthError(null);

    const { data: result, error: loginError } = await getSupabase().functions.invoke<{
      access_token: string;
      refresh_token: string;
    }>('login-with-username', {
      body: { username: normalizedUsername, password },
    });

    if (loginError) {
      if (loginError instanceof FunctionsHttpError && loginError.context instanceof Response) {
        const body = await loginError.context.clone().json().catch(() => null) as
          | { error?: string; message?: string }
          | null;
        throw new Error(getAuthErrorMessage(
          body?.error ?? body?.message ?? loginError.message,
          'Could not sign in. Try again shortly.',
        ));
      }
      throw new Error(getAuthErrorMessage(loginError, 'Could not sign in. Try again shortly.'));
    }
    if (!result?.access_token || !result.refresh_token) {
      throw new Error('The sign-in service returned an incomplete session.');
    }

    const { data, error } = await getSupabase().auth.setSession({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
    });
    if (error) throw error;
    if (!data.session?.user) throw new Error('Supabase did not return a signed-in user.');
    acceptSupabaseUser(data.session.user);
  }, [acceptSupabaseUser]);

  const signUp = useCallback(async (input: {
    fullName: string;
    businessName: string;
    username: string;
    location: string;
    email: string;
    password: string;
    operationPeriodMode: 'weeks' | 'months';
    revenueTarget: number;
  }): Promise<{ confirmationRequired: boolean }> => {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    const businessName = input.businessName.trim();
    const location = input.location.trim();

    if (!fullName || !businessName || !location || !email || !input.password) {
      throw new Error('Complete every account and business field.');
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) {
      throw new Error('Username must be 3–30 characters, start with a letter or number, and contain only letters, numbers, ".", "_" or "-".');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }
    if (input.password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (!Number.isSafeInteger(input.revenueTarget) || input.revenueTarget < 0) {
      throw new Error('Revenue target must be a non-negative whole number.');
    }

    setAuthError(null);
    const now = new Date();
    const currentPeriod = input.operationPeriodMode === 'months'
      ? new Intl.DateTimeFormat('en-US', { month: 'long' }).format(now)
      : 'Week 1';
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password: input.password,
      options: {
        data: {
          username,
          full_name: fullName,
          business_name: businessName,
          location,
          operation_period_mode: input.operationPeriodMode,
          revenue_target: input.revenueTarget,
          current_period: currentPeriod,
          onboarding_data: {
            operationPeriodMode: input.operationPeriodMode,
            revenueTarget: input.revenueTarget,
          },
        },
      },
    });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase did not return the created account.');
    if (data.session) {
      acceptSupabaseUser(data.session.user);
      return { confirmationRequired: false };
    }
    return { confirmationRequired: true };
  }, [acceptSupabaseUser]);

  const verifyEmail = useCallback(async (email: string, code: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedCode = code.trim();
    if (!normalizedEmail) throw new Error('Enter the agent email address.');
    if (!/^\d{6}$/.test(normalizedCode)) throw new Error('Enter the six-digit confirmation code.');

    const { data, error } = await getSupabase().auth.verifyOtp({
      email: normalizedEmail,
      token: normalizedCode,
      type: 'signup',
    });
    if (error) throw error;
    if (!data.session?.user) throw new Error('Supabase did not return a session after email confirmation.');
    acceptSupabaseUser(data.session.user);
  }, [acceptSupabaseUser]);

  const resendVerificationCode = useCallback(async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) throw new Error('Enter the agent email address.');
    const { error } = await getSupabase().auth.resend({
      type: 'signup',
      email: normalizedEmail,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await getSupabase().auth.signOut({ scope: 'local' });
    if (error) throw error;
    activeBusinessId.current = null;
    setUser(null);
    setActiveBusinessId(null);
    setPendingSyncCount(0);
    setCatalogRevision(0);
    setSyncMessage('');
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isLoading,
    isSyncing,
    pendingSyncCount,
    catalogRevision,
    syncMessage,
    authError,
    signIn,
    signUp,
    verifyEmail,
    resendVerificationCode,
    signOut,
    syncNow,
  }), [
    user,
    isLoading,
    isSyncing,
    pendingSyncCount,
    catalogRevision,
    syncMessage,
    authError,
    signIn,
    signUp,
    verifyEmail,
    resendVerificationCode,
    signOut,
    syncNow,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
