import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Truck,
  Users,
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { useMoapick } from '../context/MoapickContext';
import { supabase } from '../lib/supabase';
import { GroupBuy, GroupBuyParticipant } from '../types/database';
import {
  calculateDiscountRate,
  calculateEstimatedUnitAmount,
  calculateUnitProductPrice,
  formatDateShort,
  formatKrw,
  getDaysRemaining,
  getPickupMethodLabel,
  getStatusLabel,
  getStatusToneClass,
  isGroupBuyJoinable,
  isSafeHttpUrl,
  translateSupabaseError,
} from '../utils/format';

export const DetailPage: React.FC = () => {
  const {
    selectedGroupBuyId,
    navigate,
    user,
    profile,
    realtimeTick,
    refreshGroupBuys,
    showToast,
  } = useMoapick();

  const [groupBuy, setGroupBuy] = useState<GroupBuy | null>(null);
  const [participants, setParticipants] = useState<GroupBuyParticipant[]>([]);
  const [participantNicknames, setParticipantNicknames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [quantity, setQuantity] = useState(1);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!selectedGroupBuyId) {
      setLoading(false);
      setLoadError('선택된 공동구매 게시글을 찾을 수 없습니다.');
      return;
    }

    try {
      setLoadError(null);
      const [gbResult, partResult] = await Promise.all([
        supabase
          .from('group_buys')
          .select(
            'id, title, description, category, product_url, image_url, original_price_krw, total_price_krw, shipping_fee_krw, target_quantity, current_quantity, min_participants, max_participants, deadline, pickup_method, pickup_location, creator_id, creator_name, status, created_at, updated_at'
          )
          .eq('id', selectedGroupBuyId)
          .maybeSingle(),
        supabase
          .from('group_buy_participants')
          .select('*')
          .eq('group_buy_id', selectedGroupBuyId)
          .order('created_at', { ascending: true }),
      ]);

      if (gbResult.error) {
        console.error('Supabase detail group_buy fetch error:', gbResult.error);
        setLoadError(
          translateSupabaseError(gbResult.error, '공동구매 상세 정보를 불러오지 못했습니다.')
        );
        return;
      }

      if (!gbResult.data) {
        setGroupBuy(null);
        setLoadError('존재하지 않거나 삭제된 공동구매 게시글입니다.');
        return;
      }

      if (partResult.error) {
        console.error('Supabase detail participants fetch error:', partResult.error);
      }

      const loadedParticipants = (partResult.data as GroupBuyParticipant[]) ?? [];
      setGroupBuy(gbResult.data as GroupBuy);
      setParticipants(loadedParticipants);

      // Best-effort lookup of participant nicknames from profiles table
      const participantUserIds = Array.from(
        new Set(loadedParticipants.map((p) => p.user_id).filter(Boolean))
      );
      if (participantUserIds.length > 0) {
        try {
          const { data: profileRows } = await supabase
            .from('profiles')
            .select('id, username')
            .in('id', participantUserIds);
          if (profileRows) {
            const nickMap: Record<string, string> = {};
            profileRows.forEach((row: { id: string; username: string | null }) => {
              if (row.id && row.username) {
                nickMap[row.id] = row.username;
              }
            });
            setParticipantNicknames(nickMap);
          }
        } catch {
          // Ignore if profiles RLS restricts reading other users
        }
      }
    } catch (err) {
      console.error('Unexpected detail fetch error:', err);
      setLoadError('상세 정보를 불러오는 중 네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, [selectedGroupBuyId]);

  useEffect(() => {
    setLoading(true);
    setActionError(null);
    setConfirmCancelOpen(false);
    setQuantity(1);
    fetchDetail();
  }, [fetchDetail]);

  // Re-fetch when Realtime pushes updates
  useEffect(() => {
    if (realtimeTick > 0 && selectedGroupBuyId) {
      fetchDetail();
    }
  }, [realtimeTick, selectedGroupBuyId, fetchDetail]);

  const confirmedParticipants = useMemo(
    () => participants.filter((p) => p.participation_status !== 'cancelled'),
    [participants]
  );

  const cancelledParticipantsCount = useMemo(
    () => participants.filter((p) => p.participation_status === 'cancelled').length,
    [participants]
  );

  const myActiveParticipation = useMemo(() => {
    if (!user) return null;
    return (
      confirmedParticipants.find((p) => p.user_id === user.id) ?? null
    );
  }, [confirmedParticipants, user]);

  const handleJoinGroupBuy = async () => {
    if (!groupBuy) return;
    setActionError(null);

    if (!user) {
      showToast('info', '공동구매에 참여하려면 먼저 로그인해 주세요.');
      navigate('onboarding', {
        returnTo: { route: 'detail', groupBuyId: groupBuy.id },
      });
      return;
    }

    if (myActiveParticipation) {
      setActionError('이미 이 공동구매에 참여 중입니다.');
      return;
    }

    setActionLoading(true);
    try {
      const { error } = await supabase.rpc('join_group_buy', {
        p_group_buy_id: groupBuy.id,
        p_quantity: quantity,
      });

      if (error) {
        console.error('Supabase RPC join_group_buy error:', error);
        const msg = translateSupabaseError(error, '공동구매 참여 신청에 실패했습니다.');
        setActionError(msg);
        showToast('error', msg);
        return;
      }

      await Promise.all([fetchDetail(), refreshGroupBuys()]);
      showToast('success', `${quantity}개 수량으로 공동구매 참여가 완료되었습니다!`);
      setQuantity(1);
    } catch (err) {
      console.error('Unexpected join_group_buy error:', err);
      const msg = translateSupabaseError(err, '참여 신청 중 오류가 발생했습니다.');
      setActionError(msg);
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelParticipation = async () => {
    if (!myActiveParticipation) return;
    setActionError(null);
    setActionLoading(true);

    try {
      const targetGroupBuyId = groupBuy?.id ?? myActiveParticipation.group_buy_id;
      const { error } = await supabase.rpc('cancel_group_buy_participation', {
        p_group_buy_id: targetGroupBuyId,
      });

      if (error) {
        console.error('Supabase RPC cancel_group_buy_participation error:', error);
        const msg = translateSupabaseError(error, '참여 취소에 실패했습니다.');
        setActionError(msg);
        showToast('error', msg);
        return;
      }

      setConfirmCancelOpen(false);
      await Promise.all([fetchDetail(), refreshGroupBuys()]);
      showToast('info', '공동구매 참여가 취소되었습니다.');
    } catch (err) {
      console.error('Unexpected cancel_group_buy_participation error:', err);
      const msg = translateSupabaseError(err, '참여 취소 중 오류가 발생했습니다.');
      setActionError(msg);
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-12">
        <div className="animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-[4/3] rounded-3xl bg-[#F5EBE1]" />
            <div className="h-8 w-2/3 bg-[#F5EBE1] rounded" />
            <div className="h-24 w-full bg-[#F5EBE1] rounded" />
          </div>
          <div className="lg:col-span-5">
            <div className="h-96 rounded-3xl bg-white border border-[#263247]/10" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !groupBuy) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16">
        <div className="max-w-lg mx-auto bg-white rounded-3xl border border-[#263247]/10 p-10 text-center">
          <h1 className="text-lg font-bold text-[#263247] mb-2">
            {loadError || '공동구매 정보를 불러올 수 없습니다.'}
          </h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={fetchDetail}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#263247] hover:bg-[#FFF9F4]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>다시 조회</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="px-5 py-2.5 rounded-xl bg-[#263247] text-white text-xs font-semibold hover:bg-[#1c2638]"
            >
              탐색 화면으로 이동
            </button>
          </div>
        </div>
      </div>
    );
  }

  const unitProductPrice = calculateUnitProductPrice(
    groupBuy.total_price_krw,
    groupBuy.target_quantity,
    groupBuy.original_price_krw
  );
  const singleEstimatedAmount = calculateEstimatedUnitAmount(
    groupBuy.total_price_krw,
    groupBuy.shipping_fee_krw,
    groupBuy.target_quantity,
    1,
    groupBuy.original_price_krw
  );
  const selectedEstimatedAmount = calculateEstimatedUnitAmount(
    groupBuy.total_price_krw,
    groupBuy.shipping_fee_krw,
    groupBuy.target_quantity,
    quantity,
    groupBuy.original_price_krw
  );
  const discountRate = calculateDiscountRate(
    groupBuy.original_price_krw,
    unitProductPrice
  );
  const progressPct =
    groupBuy.target_quantity > 0
      ? Math.min(
          100,
          Math.round((groupBuy.current_quantity / groupBuy.target_quantity) * 100)
        )
      : 0;
  const deadlineInfo = getDaysRemaining(groupBuy.deadline);
  const joinCheck = isGroupBuyJoinable(groupBuy);
  const isMaxParticipantsReached =
    confirmedParticipants.length >= groupBuy.max_participants;
  const remainingQuantity = Math.max(
    1,
    groupBuy.target_quantity - groupBuy.current_quantity
  );

  const canJoin = joinCheck.joinable && !isMaxParticipantsReached;
  const blockedReason = !joinCheck.joinable
    ? joinCheck.reason
    : isMaxParticipantsReached
      ? '최대 참여 인원에 도달하여 더 이상 참여할 수 없습니다.'
      : undefined;

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8B929D] hover:text-[#263247] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>공동구매 목록</span>
        </button>

        <button
          type="button"
          onClick={fetchDetail}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B929D] hover:text-[#263247] transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>현황 새로고침</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Product Image, Story, Participants */}
        <div className="lg:col-span-7 space-y-8">
          <div className="aspect-[4/3] w-full rounded-3xl overflow-hidden bg-[#F5EBE1] border border-[#263247]/8">
            <ProductImage
              groupBuyId={groupBuy.id}
              src={groupBuy.image_url}
              alt={groupBuy.title}
              category={groupBuy.category}
            />
          </div>

          <div className="bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B929D]">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#263247]">
                  {groupBuy.category}
                </span>
                <span aria-hidden="true">·</span>
                <span>개설자 {groupBuy.creator_name}</span>
                <span aria-hidden="true">·</span>
                <span>등록 {formatDateShort(groupBuy.created_at)}</span>
              </div>
              <span className={getStatusToneClass(groupBuy.status)}>
                {getStatusLabel(groupBuy.status)}
              </span>
            </div>

            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-[#263247] leading-snug mb-4">
                {groupBuy.title}
              </h1>
              <p className="text-[15px] text-[#30343B]/90 leading-relaxed whitespace-pre-line">
                {groupBuy.description}
              </p>
            </div>

            {isSafeHttpUrl(groupBuy.product_url) && (
              <div className="pt-4 border-t border-[#263247]/8">
                <a
                  href={groupBuy.product_url!.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF9F4] hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/12 text-xs font-semibold transition-colors"
                >
                  <span>상품 원본 페이지 확인하기</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Participants List */}
          <div className="bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-bold text-[#263247]">
                  함께 참여 중인 이웃 ({confirmedParticipants.length}명)
                </h2>
                <p className="text-xs text-[#8B929D] mt-0.5">
                  최소 {groupBuy.min_participants}명 ~ 최대 {groupBuy.max_participants}명 모집
                  {cancelledParticipantsCount > 0
                    ? ` · 취소 내역 ${cancelledParticipantsCount}건`
                    : ''}
                </p>
              </div>
            </div>

            {confirmedParticipants.length === 0 ? (
              <div className="py-8 text-center rounded-2xl bg-[#FFF9F4] border border-[#263247]/8">
                <p className="text-sm font-medium text-[#30343B]">
                  아직 참여한 분이 없습니다.
                </p>
                <p className="text-xs text-[#8B929D] mt-1">
                  첫 번째 참여자가 되어 공동구매 시작을 응원해 보세요!
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#263247]/8">
                {confirmedParticipants.map((p, index) => {
                  const isMe = user?.id === p.user_id;
                  const displayParticipantName = isMe
                    ? profile?.username ||
                      participantNicknames[p.user_id] ||
                      user?.email?.split('@')[0] ||
                      '나'
                    : participantNicknames[p.user_id] || `참여 이웃 ${index + 1}`;
                  return (
                    <li
                      key={p.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#263247] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {displayParticipantName.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#263247] truncate">
                            {displayParticipantName}
                            {isMe && (
                              <span className="ml-1.5 text-xs text-[#FF6B6B]">
                                (나)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#8B929D]">
                            {formatDateShort(p.created_at)} 참여
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-bold text-[#263247]">
                          {p.quantity}개
                        </div>
                        <div className="text-xs text-[#8B929D]">
                          예상 {formatKrw(p.estimated_amount_krw)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Sticky Purchase / Participation Module */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-7 space-y-6">
            {/* Price Breakdown */}
            <div className="space-y-2.5 pb-5 border-b border-[#263247]/8">
              <div className="flex items-center justify-between text-xs text-[#8B929D]">
                <span>원래 가격</span>
                <span className="line-through tabular-nums">
                  {formatKrw(groupBuy.original_price_krw)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#30343B]">
                  공동구매 1개 가격
                </span>
                <div className="flex items-baseline gap-2">
                  {discountRate > 0 && (
                    <span className="text-sm font-bold text-[#FF6B6B] tabular-nums">
                      {discountRate}%
                    </span>
                  )}
                  <span className="text-2xl font-extrabold text-[#263247] tabular-nums">
                    {formatKrw(unitProductPrice)}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-[#8B929D]">
                <span>공동구매 총 상품가 · 총 배송비</span>
                <span className="tabular-nums">
                  {formatKrw(groupBuy.total_price_krw)} · 배송비{' '}
                  {formatKrw(groupBuy.shipping_fee_krw)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm pt-1">
                <span className="font-medium text-[#30343B]">
                  예상 1인 부담 금액 (1개 기준)
                </span>
                <span className="font-bold text-[#FF6B6B] tabular-nums">
                  {formatKrw(singleEstimatedAmount)}
                </span>
              </div>
            </div>

            {/* Progress & Meta */}
            <div className="space-y-3 pb-5 border-b border-[#263247]/8">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-[#263247] tabular-nums">
                  현재 {groupBuy.current_quantity}개 / 목표 {groupBuy.target_quantity}개
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    deadlineInfo.isExpired ? 'text-[#8B929D]' : 'text-[#FF6B6B]'
                  }`}
                >
                  {progressPct}% · {deadlineInfo.label}
                </span>
              </div>

              <div className="w-full h-2.5 bg-[#FFF1E8] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#FF6B6B] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <dl className="grid grid-cols-1 gap-2.5 pt-2 text-xs text-[#30343B]">
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[#8B929D]">
                    <Users className="w-3.5 h-3.5" />
                    <span>모집 인원</span>
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    현재 {confirmedParticipants.length}명 (최소 {groupBuy.min_participants} ~
                    최대 {groupBuy.max_participants}명)
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[#8B929D]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>모집 마감일</span>
                  </dt>
                  <dd className="font-semibold">{formatDateShort(groupBuy.deadline)}</dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[#8B929D]">
                    <Truck className="w-3.5 h-3.5" />
                    <span>수령 방식</span>
                  </dt>
                  <dd className="font-semibold">
                    {getPickupMethodLabel(groupBuy.pickup_method)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[#8B929D]">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>수령 장소</span>
                  </dt>
                  <dd className="font-semibold text-right max-w-[200px] truncate">
                    {groupBuy.pickup_location || '개설자 안내 예정'}
                  </dd>
                </div>
              </dl>
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FFF5F5] border border-[#FF6B6B]/40 px-4 py-3 text-xs font-semibold text-[#B91C1C]"
              >
                {actionError}
              </div>
            )}

            {/* Join or Cancel Controls */}
            {myActiveParticipation ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FFF9F4] border border-[#263247]/12 p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#FF6B6B]">
                    <span>이미 참여 신청이 완료되었습니다</span>
                    <span>참여 확정</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-bold text-[#263247] tabular-nums pt-1">
                    <span>신청 수량 {myActiveParticipation.quantity}개</span>
                    <span>
                      예상 부담 {formatKrw(myActiveParticipation.estimated_amount_krw)}
                    </span>
                  </div>
                </div>

                {!confirmCancelOpen ? (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setConfirmCancelOpen(true)}
                    className="w-full py-3.5 px-5 rounded-xl border border-[#263247]/20 text-sm font-semibold text-[#263247] hover:bg-[#FFF5F5] hover:border-[#FF6B6B]/50 hover:text-[#B91C1C] transition-colors"
                  >
                    참여 취소하기
                  </button>
                ) : (
                  <div className="rounded-2xl bg-[#FFF5F5] border border-[#FF6B6B]/35 p-4 space-y-3">
                    <p className="text-xs font-semibold text-[#B91C1C]">
                      정말 공동구매 참여를 취소하시겠습니까? 취소 내역은 마이페이지에 기록됩니다.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={handleCancelParticipation}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold transition-colors"
                      >
                        {actionLoading && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>네, 취소합니다</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => setConfirmCancelOpen(false)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-white border border-[#263247]/15 text-xs font-semibold text-[#263247]"
                      >
                        유지하기
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {canJoin && (
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#FFF9F4] border border-[#263247]/10 px-4 py-3">
                    <span className="text-sm font-semibold text-[#263247]">
                      참여 수량 선택
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="수량 감소"
                        disabled={quantity <= 1 || actionLoading}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-8 h-8 rounded-lg bg-white border border-[#263247]/15 flex items-center justify-center text-[#263247] disabled:opacity-40 hover:bg-[#263247] hover:text-white transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-bold tabular-nums text-[#263247]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="수량 증가"
                        disabled={quantity >= remainingQuantity || actionLoading}
                        onClick={() =>
                          setQuantity((q) => Math.min(remainingQuantity, q + 1))
                        }
                        className="w-8 h-8 rounded-lg bg-white border border-[#263247]/15 flex items-center justify-center text-[#263247] disabled:opacity-40 hover:bg-[#263247] hover:text-white transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {canJoin && (
                  <div className="flex items-center justify-between text-sm px-1">
                    <span className="text-[#8B929D] font-medium">
                      선택 수량 예상 부담 금액
                    </span>
                    <span className="text-lg font-extrabold text-[#263247] tabular-nums">
                      {formatKrw(selectedEstimatedAmount)}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canJoin || actionLoading}
                  onClick={handleJoinGroupBuy}
                  className="w-full inline-flex items-center justify-center gap-2 py-4 px-6 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] disabled:bg-[#8B929D]/35 disabled:text-[#30343B]/60 text-white text-sm font-bold transition-colors"
                >
                  {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {!canJoin
                      ? blockedReason || '참여 불가'
                      : user
                        ? '공동구매 참여 신청하기'
                        : '로그인하고 참여 신청하기'}
                  </span>
                </button>
              </div>
            )}

            <p className="text-[11px] text-[#8B929D] leading-relaxed text-center">
              모아픽은 참여 신청과 모집 현황 관리를 지원하며, 실제 결제는 진행하지 않습니다.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
