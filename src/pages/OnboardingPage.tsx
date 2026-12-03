import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useMoapick } from '../context/MoapickContext';
import {
  getSavedLoginEmail,
  saveLastLoginEmail,
  supabase,
} from '../lib/supabase';
import {
  CATEGORIES,
  GroupBuyCategory,
  INTEREST_OPTIONS,
  PickupMethod,
  REGION_OPTIONS,
} from '../types/database';
import { translateSupabaseError } from '../utils/format';

type AuthMode = 'login' | 'signup';

const PENDING_PROFILE_KEY = 'moapick_pending_profile_draft';

export const OnboardingPage: React.FC = () => {
  const {
    user,
    authLoading,
    ensureProfileExists,
    navigate,
    pendingReturnTo,
    clearPendingReturnTo,
    showToast,
  } = useMoapick();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState<string>(() => getSavedLoginEmail());
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [region, setRegion] = useState(REGION_OPTIONS[0]);
  const [customRegion, setCustomRegion] = useState('');
  const [interests, setInterests] = useState<string[]>(['홈카페 · 원두']);
  const [preferredCategories, setPreferredCategories] = useState<GroupBuyCategory[]>([
    '취향 공구',
  ]);
  const [pickupPreference, setPickupPreference] = useState<PickupMethod>('both');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const finishAndNavigate = () => {
    if (pendingReturnTo) {
      const target = pendingReturnTo;
      clearPendingReturnTo();
      navigate(target.route, { groupBuyId: target.groupBuyId });
      return;
    }
    navigate('home');
  };

  // Redirect already-authenticated users away from login screen to home
  useEffect(() => {
    if (!authLoading && user && !submitting && !formError) {
      finishAndNavigate();
    }
  }, [authLoading, user, submitting, formError]);

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleCategory = (cat: GroupBuyCategory) => {
    setPreferredCategories((prev) =>
      prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]
    );
  };

  const resolvedRegion = region === '직접 입력' ? customRegion.trim() : region;

  const readPendingDraft = (): {
    username?: string;
    location?: string | null;
    interests?: string[];
  } | null => {
    try {
      const raw = window.sessionStorage.getItem(PENDING_PROFILE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as {
        username?: string;
        location?: string | null;
        interests?: string[];
      };
    } catch {
      return null;
    }
  };

  const clearPendingDraft = () => {
    try {
      window.sessionStorage.removeItem(PENDING_PROFILE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setFormError('이메일과 비밀번호를 모두 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        console.error('Supabase login error:', error);
        setFormError(translateSupabaseError(error, '로그인에 실패했습니다.'));
        return;
      }

      // Update last saved email for future logins (password is never stored)
      saveLastLoginEmail(cleanEmail);

      if (data.user) {
        const draft = readPendingDraft();
        const profileResult = await ensureProfileExists(
          data.user,
          draft ?? undefined
        );

        if (profileResult.error || !profileResult.profile) {
          const msg =
            profileResult.error ||
            '사용자 프로필 정보를 확인/생성하지 못했습니다.';
          setFormError(msg);
          showToast('error', msg);
          return;
        }

        clearPendingDraft();
        showToast('success', '모아픽에 오신 것을 환영합니다!');
        finishAndNavigate();
      }
    } catch (err) {
      console.error('Unexpected login error:', err);
      setFormError(translateSupabaseError(err, '로그인 중 오류가 발생했습니다.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);

    const cleanEmail = email.trim();
    const cleanUsername = nickname.trim();

    if (!cleanEmail || !password) {
      setFormError('이메일과 비밀번호를 입력해 주세요.');
      return;
    }
    if (password.length < 6) {
      setFormError('비밀번호는 최소 6자 이상으로 설정해 주세요.');
      return;
    }
    if (!cleanUsername) {
      setFormError('사용하실 닉네임을 입력해 주세요.');
      return;
    }
    if (!resolvedRegion) {
      setFormError('활동 지역을 선택하거나 입력해 주세요.');
      return;
    }
    if (preferredCategories.length === 0) {
      setFormError('선호 공동구매 카테고리를 최소 1개 이상 선택해 주세요.');
      return;
    }

    const combinedInterests = Array.from(
      new Set([...interests, ...preferredCategories])
    );

    setSubmitting(true);
    try {
      // Save last used email (never password) and non-sensitive draft in sessionStorage
      saveLastLoginEmail(cleanEmail);
      try {
        window.sessionStorage.setItem(
          PENDING_PROFILE_KEY,
          JSON.stringify({
            username: cleanUsername,
            location: resolvedRegion,
            interests: combinedInterests,
          })
        );
      } catch {
        // Ignore storage error
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            location: resolvedRegion,
            interests: combinedInterests,
          },
        },
      });

      if (error) {
        console.error('Supabase signup error:', error);
        setFormError(translateSupabaseError(error, '회원가입에 실패했습니다.'));
        return;
      }

      if (data.session && data.user) {
        const profileResult = await ensureProfileExists(data.user, {
          username: cleanUsername,
          location: resolvedRegion,
          interests: combinedInterests,
          avatar_url: null,
          bio: null,
        });

        if (profileResult.error || !profileResult.profile) {
          const msg =
            profileResult.error ||
            '계정은 생성되었으나 profiles 테이블에 프로필 저장이 실패했습니다.';
          setFormError(msg);
          showToast('error', msg);
          return;
        }

        clearPendingDraft();
        showToast('success', '회원가입과 프로필 저장이 완료되었습니다!');
        finishAndNavigate();
      } else {
        setEmail(cleanEmail);
        setPassword('');
        setInfoNotice(
          '가입 확인 메일을 발송했습니다. 이메일 인증을 완료한 뒤 로그인 탭에서 로그인해 주세요. (가입하신 이메일이 자동으로 입력되었습니다.)'
        );
        showToast('info', '이메일 인증 메일을 확인해 주세요.');
        setMode('login');
      }
    } catch (err) {
      console.error('Unexpected signup error:', err);
      setFormError(translateSupabaseError(err, '회원가입 처리 중 오류가 발생했습니다.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-10 md:py-14">
      <div className="max-w-3xl mx-auto">
        {pendingReturnTo && !user && (
          <div className="mb-6 rounded-2xl bg-[#FFD166]/25 border border-[#FFD166] px-5 py-3.5 text-sm text-[#263247] font-medium">
            공동구매 개설 및 참여를 위해 먼저 로그인 또는 회원가입을 진행해 주세요.
          </div>
        )}

        <div className="bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-10">
          <div className="mb-8">
            <p className="text-xs font-semibold text-[#FF6B6B] mb-2">
              MOAPICK 계정
            </p>
            <h1 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight mb-2">
              {mode === 'login'
                ? '로그인하고 공구에 참여해 보세요'
                : '회원가입 및 나의 공구 취향 설정'}
            </h1>
            <p className="text-sm text-[#8B929D]">
              설정하신 지역과 관심 분야를 바탕으로 맞춤형 공동구매를 추천해 드립니다.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#FFF9F4] border border-[#263247]/10 mb-8">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setFormError(null);
              }}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#263247] shadow-sm'
                  : 'text-[#8B929D] hover:text-[#263247]'
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setFormError(null);
              }}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-[#263247] shadow-sm'
                  : 'text-[#8B929D] hover:text-[#263247]'
              }`}
            >
              회원가입 · 취향 설정
            </button>
          </div>

          {infoNotice && (
            <div className="mb-6 rounded-xl bg-[#FFF9F4] border border-[#263247]/15 px-4 py-3 text-sm text-[#263247]">
              {infoNotice}
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="mb-6 rounded-xl bg-[#FFF5F5] border border-[#FF6B6B]/40 px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {formError}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                  이메일
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@moapick.kr"
                  className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                  비밀번호
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호를 입력해 주세요"
                  className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>로그인하기</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className="px-5 py-3.5 rounded-xl border border-[#263247]/15 text-sm font-semibold text-[#263247] hover:bg-[#FFF9F4] transition-colors"
                >
                  계정이 없으신가요? 회원가입하기
                </button>
              </div>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignup} className="space-y-7">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pb-6 border-b border-[#263247]/8">
                <div>
                  <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                    이메일 <span className="text-[#FF6B6B]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@moapick.kr"
                    className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                    비밀번호 (6자 이상) <span className="text-[#FF6B6B]">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="최소 6자 이상 입력"
                    className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                    닉네임 <span className="text-[#FF6B6B]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="공동구매에서 사용할 닉네임"
                    className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                    활동 지역 <span className="text-[#FF6B6B]">*</span>
                  </label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                  >
                    {REGION_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value="직접 입력">직접 입력</option>
                  </select>
                  {region === '직접 입력' && (
                    <input
                      type="text"
                      value={customRegion}
                      onChange={(e) => setCustomRegion(e.target.value)}
                      placeholder="예: 서울 종로구, 인천 연수구"
                      className="mt-2.5 w-full px-4 py-2.5 rounded-xl border border-[#263247]/15 bg-white text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#263247] mb-2">
                  관심사 선택 (복수 선택 가능)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors text-left ${
                          active
                            ? 'bg-[#263247] border-[#263247] text-white'
                            : 'bg-[#FFF9F4] border-[#263247]/12 text-[#30343B] hover:border-[#263247]/30'
                        }`}
                      >
                        <span className="truncate">{item}</span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0 text-[#FFD166]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#263247] mb-2">
                  선호 공동구매 카테고리 <span className="text-[#FF6B6B]">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CATEGORIES.map((cat) => {
                    const active = preferredCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-[#FF6B6B] border-[#FF6B6B] text-white'
                            : 'bg-[#FFF9F4] border-[#263247]/12 text-[#30343B] hover:border-[#FF6B6B]/50'
                        }`}
                      >
                        <span>{cat}</span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#263247] mb-2">
                  선호 수령 방식 <span className="text-[#FF6B6B]">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { value: 'delivery', label: '택배 배송', desc: '집으로 편하게 배송받기' },
                      { value: 'direct', label: '직접 수령', desc: '우리 동네에서 만나 수령' },
                      { value: 'both', label: '택배 · 직거래 모두', desc: '상황에 맞춰 유연하게' },
                    ] as const
                  ).map((opt) => {
                    const active = pickupPreference === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPickupPreference(opt.value)}
                        className={`p-3.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'bg-[#263247] border-[#263247] text-white'
                            : 'bg-[#FFF9F4] border-[#263247]/12 text-[#30343B] hover:border-[#263247]/30'
                        }`}
                      >
                        <div className="text-sm font-semibold mb-0.5">{opt.label}</div>
                        <div
                          className={`text-xs ${
                            active ? 'text-white/75' : 'text-[#8B929D]'
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>가입 완료하고 시작하기</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
