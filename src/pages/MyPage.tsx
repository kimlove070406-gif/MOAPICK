import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { useMoapick } from '../context/MoapickContext';
import { supabase } from '../lib/supabase';
import {
  CATEGORIES,
  GroupBuy,
  GroupBuyParticipant,
  GroupBuyStatus,
  INTEREST_OPTIONS,
  REGION_OPTIONS,
} from '../types/database';
import {
  calculateUnitProductPrice,
  formatDateInput,
  formatDateShort,
  formatKrw,
  getStatusLabel,
  getStatusToneClass,
  isSafeHttpUrl,
  translateSupabaseError,
} from '../utils/format';

const CREATOR_STATUS_OPTIONS: { value: GroupBuyStatus; label: string }[] = [
  { value: 'recruiting', label: '모집 중' },
  { value: 'recruitment_completed', label: '모집 완료' },
  { value: 'order_preparing', label: '주문 준비 중' },
  { value: 'ordered', label: '주문 완료' },
  { value: 'completed', label: '진행 완료' },
  { value: 'cancelled', label: '모집 취소' },
];

export const MyPage: React.FC = () => {
  const {
    user,
    profile,
    refreshProfile,
    refreshGroupBuys,
    signOut,
    navigate,
    realtimeTick,
    showToast,
  } = useMoapick();

  const [activeTab, setActiveTab] = useState<'participated' | 'created'>('participated');
  const [myCreated, setMyCreated] = useState<GroupBuy[]>([]);
  const [myParticipations, setMyParticipations] = useState<GroupBuyParticipant[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Profile Edit State
  const [editingProfile, setEditingProfile] = useState(false);
  const [username, setUsername] = useState('');
  const [location, setLocation] = useState(REGION_OPTIONS[0]);
  const [customLocation, setCustomLocation] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // GroupBuy Edit Modal State
  const [editingGroupBuy, setEditingGroupBuy] = useState<GroupBuy | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editStatus, setEditStatus] = useState<GroupBuyStatus>('recruiting');
  const [savingGroupBuy, setSavingGroupBuy] = useState(false);

  // Participation Cancel Confirm State
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '');
      if (profile.location && REGION_OPTIONS.includes(profile.location)) {
        setLocation(profile.location);
        setCustomLocation('');
      } else if (profile.location) {
        setLocation('직접 입력');
        setCustomLocation(profile.location);
      }
      setInterests(profile.interests ?? []);
      setBio(profile.bio ?? '');
      setAvatarUrl(profile.avatar_url ?? '');
    } else if (user) {
      setUsername(user.email?.split('@')[0] || '');
    }
  }, [profile, user]);

  const [participantCountsByGroupBuy, setParticipantCountsByGroupBuy] = useState<
    Record<string, number>
  >({});

  const loadMyData = useCallback(async () => {
    try {
      setDataError(null);

      // 1. Always resolve the current Supabase Auth UID reliably
      let currentUid = user?.id ?? null;
      if (!currentUid) {
        const { data: authData } = await supabase.auth.getUser();
        currentUid = authData.user?.id ?? null;
      }

      if (!currentUid) {
        setMyCreated([]);
        setMyParticipations([]);
        setLoadingData(false);
        return;
      }

      // 2. Query created group_buys and user's group_buy_participants directly (no embedded join dependency)
      const [createdRes, partRes] = await Promise.all([
        supabase
          .from('group_buys')
          .select(
            'id, title, description, category, product_url, image_url, original_price_krw, total_price_krw, shipping_fee_krw, target_quantity, current_quantity, min_participants, max_participants, deadline, pickup_method, pickup_location, creator_id, creator_name, status, created_at, updated_at'
          )
          .eq('creator_id', currentUid)
          .order('created_at', { ascending: false }),
        supabase
          .from('group_buy_participants')
          .select('*')
          .eq('user_id', currentUid)
          .order('created_at', { ascending: false }),
      ]);

      if (createdRes.error) {
        console.error('Supabase my created group_buys error:', createdRes.error);
        setDataError(
          translateSupabaseError(createdRes.error, '내 공동구매 내역을 불러오지 못했습니다.')
        );
      } else {
        setMyCreated((createdRes.data as GroupBuy[]) ?? []);
      }

      if (partRes.error) {
        console.error('Supabase my participations error:', partRes.error);
        setDataError(
          translateSupabaseError(
            partRes.error,
            '참여 내역을 불러오지 못했습니다. 접근 권한(RLS) 또는 네트워크 상태를 확인해 주세요.'
          )
        );
        setMyParticipations([]);
        return;
      }

      const rawParticipations = (partRes.data as GroupBuyParticipant[]) ?? [];
      if (rawParticipations.length === 0) {
        setMyParticipations([]);
        setParticipantCountsByGroupBuy({});
        return;
      }

      // 3. Fetch linked group_buys rows separately by group_buy_id
      const groupBuyIds = Array.from(
        new Set(
          rawParticipations
            .map((row) => row.group_buy_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      const groupBuyMap: Record<string, GroupBuy> = {};
      if (groupBuyIds.length > 0) {
        const { data: gbRows, error: gbErr } = await supabase
          .from('group_buys')
          .select(
            'id, title, description, category, product_url, image_url, original_price_krw, total_price_krw, shipping_fee_krw, target_quantity, current_quantity, min_participants, max_participants, deadline, pickup_method, pickup_location, creator_id, creator_name, status, created_at, updated_at'
          )
          .in('id', groupBuyIds);

        if (gbErr) {
          console.error('Supabase linked group_buys fetch error:', gbErr);
        } else if (gbRows) {
          (gbRows as GroupBuy[]).forEach((gb) => {
            groupBuyMap[gb.id] = gb;
          });
        }

        // 4. Best-effort count of current active participants per group_buy_id
        try {
          const { data: countRows, error: countErr } = await supabase
            .from('group_buy_participants')
            .select('group_buy_id, participation_status')
            .in('group_buy_id', groupBuyIds);

          if (!countErr && countRows) {
            const counts: Record<string, number> = {};
            countRows.forEach((row) => {
              if (row.participation_status !== 'cancelled' && row.group_buy_id) {
                counts[row.group_buy_id] = (counts[row.group_buy_id] || 0) + 1;
              }
            });
            setParticipantCountsByGroupBuy(counts);
          }
        } catch (countCatchErr) {
          console.error('Participant count lookup skipped:', countCatchErr);
        }
      }

      const enrichedParticipations: GroupBuyParticipant[] = rawParticipations.map((row) => ({
        ...row,
        group_buys: groupBuyMap[row.group_buy_id] ?? null,
      }));

      setMyParticipations(enrichedParticipations);
    } catch (err) {
      console.error('Unexpected mypage load error:', err);
      setDataError('마이페이지 정보를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    setLoadingData(true);
    loadMyData();
  }, [loadMyData]);

  useEffect(() => {
    if (realtimeTick > 0 && user) {
      loadMyData();
    }
  }, [realtimeTick, user, loadMyData]);

  const activeParticipations = useMemo(
    () => myParticipations.filter((p) => p.participation_status !== 'cancelled'),
    [myParticipations]
  );

  const cancelledParticipations = useMemo(
    () => myParticipations.filter((p) => p.participation_status === 'cancelled'),
    [myParticipations]
  );

  if (!user) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16">
        <div className="max-w-lg mx-auto bg-white rounded-3xl border border-[#263247]/10 p-8 md:p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF9F4] border border-[#263247]/10 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-[#FF6B6B]" />
          </div>
          <h1 className="text-xl font-bold text-[#263247] mb-2">
            마이페이지는 로그인 후 이용할 수 있습니다
          </h1>
          <p className="text-sm text-[#8B929D] mb-6">
            내가 개설하거나 참여한 공동구매 내역과 취향 정보를 한눈에 관리해 보세요.
          </p>
          <button
            type="button"
            onClick={() => navigate('onboarding', { returnTo: { route: 'mypage' } })}
            className="w-full py-3.5 px-6 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-sm font-semibold transition-colors"
          >
            로그인 · 회원가입하기
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedLocation =
      location === '직접 입력' ? customLocation.trim() : location;
    if (!username.trim()) {
      showToast('error', '닉네임을 입력해 주세요.');
      return;
    }
    if (!resolvedLocation) {
      showToast('error', '활동 지역을 입력해 주세요.');
      return;
    }
    if (avatarUrl.trim() && !isSafeHttpUrl(avatarUrl)) {
      showToast('error', '프로필 이미지 URL은 http:// 또는 https://로 시작해야 합니다.');
      return;
    }

    setSavingProfile(true);
    try {
      const { error } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          username: username.trim(),
          location: resolvedLocation,
          interests,
          bio: bio.trim() || null,
          avatar_url: avatarUrl.trim() || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (error) {
        console.error('Supabase profile update error:', error);
        showToast('error', translateSupabaseError(error, '프로필 수정에 실패했습니다.'));
        return;
      }

      await refreshProfile(user.id);
      setEditingProfile(false);
      showToast('success', '프로필 정보가 업데이트되었습니다.');
    } catch (err) {
      console.error('Unexpected profile update error:', err);
      showToast('error', '프로필 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingProfile(false);
    }
  };

  const openEditGroupBuy = (gb: GroupBuy) => {
    setEditingGroupBuy(gb);
    setEditTitle(gb.title);
    setEditDescription(gb.description);
    setEditImageUrl(gb.image_url || '');
    setEditLocation(gb.pickup_location || '');
    setEditDeadline(formatDateInput(gb.deadline));
    setEditStatus(gb.status);
  };

  const handleUpdateGroupBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroupBuy) return;
    if (!editTitle.trim() || !editDescription.trim()) {
      showToast('error', '상품명과 설명을 모두 입력해 주세요.');
      return;
    }
    if (editImageUrl.trim() && !isSafeHttpUrl(editImageUrl)) {
      showToast('error', '상품 이미지 URL은 http:// 또는 https://로 시작해야 합니다.');
      return;
    }

    setSavingGroupBuy(true);
    try {
      const deadlineIso = editDeadline
        ? new Date(`${editDeadline}T23:59:59`).toISOString()
        : editingGroupBuy.deadline;

      const { error } = await supabase
        .from('group_buys')
        .update({
          title: editTitle.trim(),
          description: editDescription.trim(),
          image_url: editImageUrl.trim() || null,
          pickup_location: editLocation.trim() || null,
          deadline: deadlineIso,
          status: editStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingGroupBuy.id)
        .eq('creator_id', user.id);

      if (error) {
        console.error('Supabase group_buy update error:', error);
        showToast('error', translateSupabaseError(error, '게시글 수정에 실패했습니다.'));
        return;
      }

      setEditingGroupBuy(null);
      await Promise.all([loadMyData(), refreshGroupBuys()]);
      showToast('success', '공동구매 게시글 정보가 수정되었습니다.');
    } catch (err) {
      console.error('Unexpected group_buy update error:', err);
      showToast('error', '게시글 수정 중 오류가 발생했습니다.');
    } finally {
      setSavingGroupBuy(false);
    }
  };

  const handleCancelParticipation = async (participantId: string, groupBuyId: string) => {
    if (!user || !groupBuyId) return;
    setCancellingId(participantId);
    setDataError(null);
    try {
      const { error } = await supabase.rpc('cancel_group_buy_participation', {
        p_group_buy_id: groupBuyId,
      });

      if (error) {
        console.error('Supabase cancel_group_buy_participation error:', error);
        const msg = translateSupabaseError(error, '참여 취소에 실패했습니다.');
        setDataError(msg);
        showToast('error', msg);
        return;
      }

      setConfirmCancelId(null);
      setMyParticipations((prev) =>
        prev.map((item) =>
          item.id === participantId
            ? { ...item, participation_status: 'cancelled' }
            : item
        )
      );
      await Promise.all([loadMyData(), refreshGroupBuys()]);
      showToast('info', '참여가 취소되었습니다.');
    } catch (err) {
      console.error('Unexpected cancel error:', err);
      const msg = translateSupabaseError(err, '참여 취소 처리 중 오류가 발생했습니다.');
      setDataError(msg);
      showToast('error', msg);
    } finally {
      setCancellingId(null);
    }
  };

  const displayName =
    profile?.username || user.email?.split('@')[0] || '모아픽 회원';

  const allInterestChoices = Array.from(new Set([...INTEREST_OPTIONS, ...CATEGORIES]));

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12 space-y-8">
      {/* Profile Card */}
      <section className="bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4 md:gap-5">
            {profile?.avatar_url && isSafeHttpUrl(profile.avatar_url) ? (
              <img
                src={profile.avatar_url}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-[#263247]/10 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#263247] text-white text-2xl font-extrabold flex items-center justify-center shrink-0">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl md:text-2xl font-bold text-[#263247]">
                  {displayName}
                </h1>
                <span className="text-xs font-medium text-[#8B929D]">
                  {user.email}
                </span>
              </div>

              {profile ? (
                <div className="text-sm text-[#30343B]/85 space-y-1">
                  <p>
                    <span className="text-[#8B929D]">활동 지역:</span>{' '}
                    <span className="font-semibold text-[#263247]">
                      {profile.location || '미설정'}
                    </span>
                    {profile.bio && (
                      <>
                        <span className="mx-2 text-[#8B929D]" aria-hidden="true">
                          ·
                        </span>
                        <span>{profile.bio}</span>
                      </>
                    )}
                  </p>
                  <p className="text-xs text-[#8B929D]">
                    관심 분야: {(profile.interests ?? []).join(', ') || '미설정'}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#FF6B6B] font-medium">
                  아직 프로필 정보가 설정되지 않았습니다. 오른쪽 수정 버튼을 눌러 설정해 주세요.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setEditingProfile((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFF9F4] hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/15 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editingProfile ? '수정 닫기' : '프로필 수정'}</span>
            </button>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#8B929D] hover:text-[#B91C1C] hover:border-[#FF6B6B]/40 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>로그아웃</span>
            </button>
          </div>
        </div>

        {/* Inline Profile Editor */}
        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-7 pt-7 border-t border-[#263247]/10 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  닉네임
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  활동 지역
                </label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  <option value="직접 입력">직접 입력</option>
                </select>
                {location === '직접 입력' && (
                  <input
                    type="text"
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="활동 지역을 입력해 주세요"
                    className="mt-2 w-full px-3.5 py-2 rounded-xl border border-[#263247]/15 text-sm"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  한 줄 소개 (선택)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="함께 공구할 이웃에게 간단한 인사말을 남겨보세요"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  프로필 이미지 URL (선택)
                </label>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#263247] mb-2">
                관심 분야 · 선호 공구
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {allInterestChoices.map((item) => {
                  const active = interests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setInterests((prev) =>
                          prev.includes(item)
                            ? prev.filter((x) => x !== item)
                            : [...prev, item]
                        )
                      }
                      className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#263247] border-[#263247] text-white'
                          : 'bg-[#FFF9F4] border-[#263247]/12 text-[#30343B]'
                      }`}
                    >
                      <span className="truncate">{item}</span>
                      {active && <Check className="w-3 h-3 text-[#FFD166] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold"
              >
                {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>변경사항 저장</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-4 py-2.5 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#263247]"
              >
                취소
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Tabs + Refresh */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="inline-flex p-1 rounded-xl bg-white border border-[#263247]/10 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('participated')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'participated'
                  ? 'bg-[#263247] text-white'
                  : 'text-[#8B929D] hover:text-[#263247]'
              }`}
            >
              내가 참여한 공동구매 ({myParticipations.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('created')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'created'
                  ? 'bg-[#263247] text-white'
                  : 'text-[#8B929D] hover:text-[#263247]'
              }`}
            >
              내가 개설한 공동구매 ({myCreated.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadMyData}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B929D] hover:text-[#263247]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>새로고침</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('create')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>새 공구 열기</span>
            </button>
          </div>
        </div>

        {dataError && (
          <div className="rounded-xl bg-[#FFF5F5] border border-[#FF6B6B]/40 px-4 py-3 text-sm text-[#B91C1C]">
            {dataError}
          </div>
        )}

        {loadingData ? (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-32 rounded-2xl bg-white border border-[#263247]/8 animate-pulse"
              />
            ))}
          </div>
        ) : activeTab === 'participated' ? (
          myParticipations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#263247]/10 p-12 text-center">
              <h2 className="text-base font-bold text-[#263247] mb-1.5">
                아직 참여한 공동구매가 없습니다
              </h2>
              <p className="text-sm text-[#8B929D] mb-5">
                마음에 드는 상품을 찾아 이웃과 함께 공동구매에 참여해 보세요.
              </p>
              <button
                type="button"
                onClick={() => navigate('home')}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold"
              >
                공동구매 둘러보기
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Active Participations */}
              <div className="space-y-4">
                <h2 className="text-base font-bold text-[#263247]">
                  참여 중인 내역 ({activeParticipations.length})
                </h2>
                {activeParticipations.length === 0 ? (
                  <p className="text-sm text-[#8B929D] bg-white rounded-2xl border border-[#263247]/8 p-6">
                    현재 진행 중인 참여 내역이 없습니다.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {activeParticipations.map((p) => {
                      const gb = p.group_buys;
                      const unitPrice = gb
                        ? calculateUnitProductPrice(
                            gb.total_price_krw,
                            gb.target_quantity,
                            gb.original_price_krw
                          )
                        : null;
                      const currentParticipantsCount =
                        participantCountsByGroupBuy[p.group_buy_id];

                      return (
                        <div
                          key={p.id}
                          className="bg-white rounded-2xl border border-[#263247]/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-5"
                        >
                          <div className="flex items-start gap-4 min-w-0">
                            <div className="w-24 aspect-[4/3] rounded-xl overflow-hidden bg-[#F5EBE1] shrink-0">
                              <ProductImage
                                groupBuyId={p.group_buy_id}
                                src={gb?.image_url}
                                alt={gb?.title || '공동구매 상품'}
                                category={gb?.category}
                                compact
                              />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B929D]">
                                <span className="font-semibold text-[#263247]">
                                  {gb?.category || '공동구매'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className={getStatusToneClass(gb?.status)}>
                                  {getStatusLabel(gb?.status)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDateShort(p.created_at)} 신청</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate('detail', { groupBuyId: p.group_buy_id })
                                }
                                className="text-left text-base font-bold text-[#263247] hover:text-[#FF6B6B] transition-colors line-clamp-1"
                              >
                                {gb?.title || '공동구매 상품'}
                              </button>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#30343B] tabular-nums">
                                {unitPrice !== null && (
                                  <>
                                    <span>
                                      공구 가격{' '}
                                      <strong className="text-[#263247]">
                                        {formatKrw(unitPrice)}
                                      </strong>
                                    </span>
                                    <span className="text-[#8B929D]" aria-hidden="true">
                                      ·
                                    </span>
                                  </>
                                )}
                                <span>
                                  내 신청 <strong className="text-[#263247]">{p.quantity}개</strong> (
                                  <strong className="text-[#FF6B6B]">
                                    {formatKrw(p.estimated_amount_krw)}
                                  </strong>
                                  )
                                </span>
                                {gb && (
                                  <>
                                    <span className="text-[#8B929D]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span>
                                      모집 인원{' '}
                                      <strong className="text-[#263247]">
                                        {gb.min_participants}~{gb.max_participants}명
                                      </strong>
                                    </span>
                                    <span className="text-[#8B929D]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span>
                                      현재 참여{' '}
                                      <strong className="text-[#263247]">
                                        {currentParticipantsCount !== undefined
                                          ? `${currentParticipantsCount}명`
                                          : `${gb.current_quantity}/${gb.target_quantity}개`}
                                      </strong>
                                      {currentParticipantsCount !== undefined &&
                                        ` (${gb.current_quantity}/${gb.target_quantity}개)`}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                navigate('detail', { groupBuyId: p.group_buy_id })
                              }
                              className="px-4 py-2 rounded-xl bg-[#FFF9F4] hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/15 text-xs font-semibold transition-colors"
                            >
                              상세보기
                            </button>

                            {confirmCancelId === p.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={cancellingId === p.id}
                                  onClick={() => handleCancelParticipation(p.id, p.group_buy_id)}
                                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FF6B6B] text-white text-xs font-semibold"
                                >
                                  {cancellingId === p.id && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  <span>취소 확인</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="px-3 py-2 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#8B929D]"
                                >
                                  닫기
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(p.id)}
                                className="px-4 py-2 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#8B929D] hover:text-[#B91C1C] hover:border-[#FF6B6B]/40 transition-colors"
                              >
                                참여 취소
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cancelled Participations */}
              {cancelledParticipations.length > 0 && (
                <div className="space-y-3 pt-4 border-t border-[#263247]/8">
                  <h2 className="text-sm font-bold text-[#8B929D]">
                    취소된 참여 내역 ({cancelledParticipations.length})
                  </h2>
                  <div className="space-y-3">
                    {cancelledParticipations.map((p) => {
                      const gb = p.group_buys;
                      return (
                        <div
                          key={p.id}
                          className="bg-white/70 rounded-2xl border border-[#263247]/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-[#8B929D] mb-0.5">
                              참여 취소됨 · {formatDateShort(p.updated_at || p.created_at)}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                navigate('detail', { groupBuyId: p.group_buy_id })
                              }
                              className="text-sm font-semibold text-[#30343B] hover:text-[#FF6B6B] truncate block"
                            >
                              {gb?.title || '공동구매 게시글'}
                            </button>
                          </div>
                          <div className="text-xs text-[#8B929D] tabular-nums shrink-0">
                            취소 수량 {p.quantity}개 · {formatKrw(p.estimated_amount_krw)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )
        ) : myCreated.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#263247]/10 p-12 text-center">
            <h2 className="text-base font-bold text-[#263247] mb-1.5">
              아직 개설한 공동구매가 없습니다
            </h2>
            <p className="text-sm text-[#8B929D] mb-5">
              함께 사고 싶은 상품을 등록해 직접 공동구매를 이끌어 보세요.
            </p>
            <button
              type="button"
              onClick={() => navigate('create')}
              className="px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold"
            >
              첫 공동구매 개설하기
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {myCreated.map((gb) => {
              const unitPrice = calculateUnitProductPrice(
                gb.total_price_krw,
                gb.target_quantity,
                gb.original_price_krw
              );
              return (
                <div
                  key={gb.id}
                  className="bg-white rounded-2xl border border-[#263247]/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-24 aspect-[4/3] rounded-xl overflow-hidden bg-[#F5EBE1] shrink-0">
                      <ProductImage
                        groupBuyId={gb.id}
                        src={gb.image_url}
                        alt={gb.title}
                        category={gb.category}
                        compact
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B929D]">
                        <span className="font-semibold text-[#263247]">
                          {gb.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={getStatusToneClass(gb.status)}>
                          {getStatusLabel(gb.status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>마감 {formatDateShort(gb.deadline)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('detail', { groupBuyId: gb.id })}
                        className="text-left text-base font-bold text-[#263247] hover:text-[#FF6B6B] transition-colors line-clamp-1"
                      >
                        {gb.title}
                      </button>
                      <div className="text-xs text-[#30343B] tabular-nums">
                        1개당 {formatKrw(unitPrice)}
                        <span className="mx-2 text-[#8B929D]" aria-hidden="true">
                          ·
                        </span>
                        모집 현황{' '}
                        <span className="font-bold text-[#FF6B6B]">
                          {gb.current_quantity} / {gb.target_quantity}개
                        </span>
                        {gb.pickup_location && (
                          <>
                            <span className="mx-2 text-[#8B929D]" aria-hidden="true">
                              ·
                            </span>
                            <span>{gb.pickup_location}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('detail', { groupBuyId: gb.id })}
                      className="px-4 py-2 rounded-xl bg-[#FFF9F4] hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/15 text-xs font-semibold transition-colors"
                    >
                      상세보기
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditGroupBuy(gb)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#263247]/20 text-xs font-semibold text-[#263247] hover:bg-[#263247] hover:text-white transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>수정 · 상태 관리</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Created GroupBuy Modal */}
      {editingGroupBuy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-group-buy-title"
          className="fixed inset-0 z-50 bg-[#263247]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#263247]/10 max-w-lg w-full p-6 md:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="edit-group-buy-title"
                className="text-lg font-bold text-[#263247]"
              >
                공동구매 게시글 수정 및 상태 관리
              </h2>
              <button
                type="button"
                aria-label="모달 닫기"
                onClick={() => setEditingGroupBuy(null)}
                className="p-1.5 rounded-lg text-[#8B929D] hover:text-[#263247]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateGroupBuy} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  진행 상태
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as GroupBuyStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm text-[#263247] font-semibold focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                >
                  {CREATOR_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  상품명
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  상품 이미지 URL
                </label>
                <input
                  type="url"
                  value={editImageUrl}
                  onChange={(e) => setEditImageUrl(e.target.value)}
                  placeholder="https://... (비워두면 이미지 없음으로 표시됩니다)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                />
                <div className="mt-2.5 aspect-[4/3] w-44 rounded-xl overflow-hidden border border-[#263247]/10 bg-[#F5EBE1]">
                  <ProductImage
                    groupBuyId={editingGroupBuy.id}
                    src={editImageUrl.trim() || null}
                    alt={editTitle.trim() || editingGroupBuy.title}
                    category={editingGroupBuy.category}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  상품 설명
                </label>
                <textarea
                  rows={4}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                    수령 장소
                  </label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                    모집 마감일
                  </label>
                  <input
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingGroupBuy(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#263247]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={savingGroupBuy}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold"
                >
                  {savingGroupBuy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>저장하기</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
