import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { AppRoute, GroupBuy, GroupBuyCategory, Profile } from '../types/database';
import { translateSupabaseError } from '../utils/format';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ProfileDraftInput {
  username?: string;
  location?: string | null;
  interests?: string[];
  bio?: string | null;
  avatar_url?: string | null;
}

export interface EnsureProfileResult {
  profile: Profile | null;
  created: boolean;
  error: string | null;
}

interface NavigateOptions {
  groupBuyId?: string;
  category?: GroupBuyCategory | 'all';
  returnTo?: { route: AppRoute; groupBuyId?: string };
}

interface MoapickContextValue {
  route: AppRoute;
  selectedGroupBuyId: string | null;
  exploreCategoryFilter: GroupBuyCategory | 'all';
  setExploreCategoryFilter: (cat: GroupBuyCategory | 'all') => void;
  pendingReturnTo: { route: AppRoute; groupBuyId?: string } | null;
  clearPendingReturnTo: () => void;
  navigate: (nextRoute: AppRoute, options?: NavigateOptions) => void;

  session: Session | null;
  user: User | null;
  profile: Profile | null;
  authLoading: boolean;
  refreshProfile: (userId?: string) => Promise<Profile | null>;
  ensureProfileExists: (
    authUser: User,
    draft?: ProfileDraftInput
  ) => Promise<EnsureProfileResult>;
  signOut: () => Promise<void>;

  groupBuys: GroupBuy[];
  groupBuysLoading: boolean;
  groupBuysError: string | null;
  refreshGroupBuys: () => Promise<void>;

  realtimeStatus: 'connecting' | 'connected' | 'error';
  realtimeTick: number;
  reconnectRealtime: () => void;

  toasts: ToastItem[];
  showToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

const MoapickContext = createContext<MoapickContextValue | undefined>(undefined);

const PROFILE_SELECT_COLUMNS =
  'id, username, avatar_url, bio, interests, location, created_at, updated_at';

function parseUrlState(): { route: AppRoute; groupBuyId: string | null } {
  if (typeof window === 'undefined') {
    return { route: 'landing', groupBuyId: null };
  }
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view') as AppRoute | null;
  const id = params.get('id');
  const validRoutes: AppRoute[] = ['landing', 'onboarding', 'home', 'create', 'detail', 'mypage'];
  if (view && validRoutes.includes(view)) {
    if (view === 'detail' && !id) {
      return { route: 'home', groupBuyId: null };
    }
    return { route: view, groupBuyId: id };
  }
  return { route: 'landing', groupBuyId: null };
}

export const MoapickProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = parseUrlState();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [selectedGroupBuyId, setSelectedGroupBuyId] = useState<string | null>(initial.groupBuyId);
  const [exploreCategoryFilter, setExploreCategoryFilter] = useState<GroupBuyCategory | 'all'>('all');
  const [pendingReturnTo, setPendingReturnTo] = useState<{ route: AppRoute; groupBuyId?: string } | null>(null);

  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [groupBuys, setGroupBuys] = useState<GroupBuy[]>([]);
  const [groupBuysLoading, setGroupBuysLoading] = useState<boolean>(true);
  const [groupBuysError, setGroupBuysError] = useState<string | null>(null);

  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [realtimeTick, setRealtimeTick] = useState<number>(0);
  const [realtimeKey, setRealtimeKey] = useState<number>(0);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      if (mountedRef.current) {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearPendingReturnTo = useCallback(() => {
    setPendingReturnTo(null);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, options?: NavigateOptions) => {
    if (options?.category !== undefined) {
      setExploreCategoryFilter(options.category);
    }
    if (options?.returnTo) {
      setPendingReturnTo(options.returnTo);
    }

    const nextId = options?.groupBuyId ?? null;
    if (nextRoute === 'detail' && nextId) {
      setSelectedGroupBuyId(nextId);
    } else if (nextRoute !== 'detail') {
      setSelectedGroupBuyId(null);
    }

    setRoute(nextRoute);

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams();
      if (nextRoute !== 'landing') {
        params.set('view', nextRoute);
      }
      if (nextRoute === 'detail' && nextId) {
        params.set('id', nextId);
      }
      const query = params.toString();
      const targetUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
      window.history.pushState({ route: nextRoute, groupBuyId: nextId }, '', targetUrl);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseUrlState();
      setRoute(parsed.route);
      setSelectedGroupBuyId(parsed.groupBuyId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshProfile = useCallback(async (userId?: string): Promise<Profile | null> => {
    const targetUserId = userId ?? user?.id;
    if (!targetUserId) {
      setProfile(null);
      return null;
    }
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_SELECT_COLUMNS)
        .eq('id', targetUserId)
        .maybeSingle();

      if (error) {
        console.error('Supabase profile fetch error:', error);
        return null;
      }

      if (mountedRef.current) {
        setProfile((data as Profile | null) ?? null);
      }
      return (data as Profile | null) ?? null;
    } catch (err) {
      console.error('Unexpected profile fetch error:', err);
      return null;
    }
  }, [user?.id]);

  /**
   * Ensures a row exists in `profiles` for the given Auth UID without ever
   * overwriting or deleting an already existing profile row.
   */
  const ensureProfileExists = useCallback(
    async (
      authUser: User,
      draft?: ProfileDraftInput
    ): Promise<EnsureProfileResult> => {
      try {
        // 1. Check whether profile already exists
        const { data: existing, error: selectErr } = await supabase
          .from('profiles')
          .select(PROFILE_SELECT_COLUMNS)
          .eq('id', authUser.id)
          .maybeSingle();

        if (selectErr) {
          console.error('Supabase profiles check error:', selectErr);
          return {
            profile: null,
            created: false,
            error: translateSupabaseError(selectErr, '프로필 정보를 확인하지 못했습니다.'),
          };
        }

        if (existing) {
          if (mountedRef.current) {
            setProfile(existing as Profile);
          }
          return {
            profile: existing as Profile,
            created: false,
            error: null,
          };
        }

        // 2. No profile exists yet -> create using Auth UID and exact table columns
        const resolvedUsername =
          draft?.username?.trim() ||
          (authUser.user_metadata?.username as string | undefined)?.trim() ||
          (authUser.user_metadata?.nickname as string | undefined)?.trim() ||
          authUser.email?.split('@')[0] ||
          '모아픽 회원';

        const resolvedLocation =
          draft?.location !== undefined
            ? draft.location
            : ((authUser.user_metadata?.location as string | undefined) ?? null);

        const resolvedInterests =
          draft?.interests !== undefined
            ? draft.interests
            : Array.isArray(authUser.user_metadata?.interests)
              ? (authUser.user_metadata.interests as string[])
              : [];

        const insertPayload = {
          id: authUser.id,
          username: resolvedUsername,
          avatar_url: draft?.avatar_url ?? null,
          bio: draft?.bio ?? null,
          interests: resolvedInterests,
          location: resolvedLocation,
        };

        const { error: insertErr } = await supabase
          .from('profiles')
          .insert(insertPayload);

        if (insertErr) {
          const isDuplicate =
            insertErr.code === '23505' ||
            insertErr.message.toLowerCase().includes('duplicate');

          if (!isDuplicate) {
            console.error('Supabase profiles insert error:', insertErr);
            return {
              profile: null,
              created: false,
              error: translateSupabaseError(insertErr, '프로필 정보 저장에 실패했습니다.'),
            };
          }
        }

        // 3. Verify that the row actually exists in profiles after insert
        const { data: verified, error: verifyErr } = await supabase
          .from('profiles')
          .select(PROFILE_SELECT_COLUMNS)
          .eq('id', authUser.id)
          .maybeSingle();

        if (verifyErr || !verified) {
          console.error('Supabase profiles verification error:', verifyErr);
          return {
            profile: null,
            created: false,
            error: verifyErr
              ? translateSupabaseError(verifyErr, '프로필 저장 확인 중 오류가 발생했습니다.')
              : '프로필이 데이터베이스에 정상적으로 저장되지 않았습니다. RLS 정책을 확인해 주세요.',
          };
        }

        if (mountedRef.current) {
          setProfile(verified as Profile);
        }
        return {
          profile: verified as Profile,
          created: !insertErr,
          error: null,
        };
      } catch (err) {
        console.error('Unexpected ensureProfileExists error:', err);
        return {
          profile: null,
          created: false,
          error: translateSupabaseError(err, '프로필 처리 중 오류가 발생했습니다.'),
        };
      }
    },
    []
  );

  const refreshGroupBuys = useCallback(async () => {
    try {
      setGroupBuysError(null);
      const { data, error } = await supabase
        .from('group_buys')
        .select(
          'id, title, description, category, product_url, image_url, original_price_krw, total_price_krw, shipping_fee_krw, target_quantity, current_quantity, min_participants, max_participants, deadline, pickup_method, pickup_location, creator_id, creator_name, status, created_at, updated_at'
        )
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Supabase group_buys fetch error:', error);
        if (mountedRef.current) {
          setGroupBuysError(translateSupabaseError(error, '공동구매 목록을 불러오지 못했습니다.'));
        }
        return;
      }

      if (mountedRef.current) {
        setGroupBuys((data as GroupBuy[]) ?? []);
      }
    } catch (err) {
      console.error('Unexpected group_buys fetch error:', err);
      if (mountedRef.current) {
        setGroupBuysError('Supabase 서버와 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      if (mountedRef.current) {
        setGroupBuysLoading(false);
      }
    }
  }, []);

  // Auth initialization and listener
  useEffect(() => {
    let active = true;

    const initAuth = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          console.error('Supabase auth session error:', error);
        }
        if (!active) return;
        const currentSession = data?.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          const existing = await refreshProfile(currentSession.user.id);
          if (!existing && active) {
            await ensureProfileExists(currentSession.user);
          }
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.error('Auth initialization failed:', err);
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    };

    initAuth();

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        const existing = await refreshProfile(nextSession.user.id);
        if (!existing && active && event !== 'SIGNED_OUT') {
          await ensureProfileExists(nextSession.user);
        }
      } else {
        setProfile(null);
        if (event === 'SIGNED_OUT') {
          navigate('onboarding');
        }
      }
      setAuthLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [refreshProfile, ensureProfileExists, navigate]);

  // Initial groupBuys load
  useEffect(() => {
    refreshGroupBuys();
  }, [refreshGroupBuys]);

  // Centralized single Realtime subscription (prevents duplicate channels)
  useEffect(() => {
    setRealtimeStatus('connecting');
    const channel = supabase
      .channel('moapick-live-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_buys',
        },
        () => {
          refreshGroupBuys();
          if (mountedRef.current) {
            setRealtimeTick((t) => t + 1);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_buy_participants',
        },
        () => {
          refreshGroupBuys();
          if (mountedRef.current) {
            setRealtimeTick((t) => t + 1);
          }
        }
      )
      .subscribe((status) => {
        if (!mountedRef.current) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Supabase Realtime subscription error:', status);
          setRealtimeStatus('error');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshGroupBuys, realtimeKey]);

  const reconnectRealtime = useCallback(() => {
    refreshGroupBuys();
    setRealtimeTick((t) => t + 1);
    setRealtimeKey((k) => k + 1);
  }, [refreshGroupBuys]);

  const signOut = useCallback(async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Sign out error:', error);
        showToast('error', translateSupabaseError(error, '로그아웃에 실패했습니다.'));
        return;
      }
      setProfile(null);
      setSession(null);
      setUser(null);
      showToast('info', '로그아웃되었습니다.');
      navigate('onboarding');
    } catch (err) {
      console.error('Unexpected sign out error:', err);
      showToast('error', '로그아웃 중 오류가 발생했습니다.');
    }
  }, [navigate, showToast]);

  return (
    <MoapickContext.Provider
      value={{
        route,
        selectedGroupBuyId,
        exploreCategoryFilter,
        setExploreCategoryFilter,
        pendingReturnTo,
        clearPendingReturnTo,
        navigate,
        session,
        user,
        profile,
        authLoading,
        refreshProfile,
        ensureProfileExists,
        signOut,
        groupBuys,
        groupBuysLoading,
        groupBuysError,
        refreshGroupBuys,
        realtimeStatus,
        realtimeTick,
        reconnectRealtime,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </MoapickContext.Provider>
  );
};

export function useMoapick(): MoapickContextValue {
  const ctx = useContext(MoapickContext);
  if (!ctx) {
    throw new Error('useMoapick must be used inside MoapickProvider');
  }
  return ctx;
}
