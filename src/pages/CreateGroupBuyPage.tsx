import React, { useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Loader2, Lock } from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { useMoapick } from '../context/MoapickContext';
import { supabase } from '../lib/supabase';
import {
  CATEGORIES,
  GroupBuyCategory,
  PickupMethod,
  REGION_OPTIONS,
} from '../types/database';
import {
  calculateDiscountRate,
  calculateEstimatedUnitAmount,
  calculateUnitProductPrice,
  formatDateShort,
  formatKrw,
  getPickupMethodLabel,
  isSafeHttpUrl,
  translateSupabaseError,
} from '../utils/format';

function getDefaultDeadlineDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const CreateGroupBuyPage: React.FC = () => {
  const { user, profile, navigate, refreshGroupBuys, showToast } = useMoapick();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GroupBuyCategory>('취향 공구');
  const [productUrl, setProductUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [originalPriceStr, setOriginalPriceStr] = useState('30000');
  const [totalPriceStr, setTotalPriceStr] = useState('22000');
  const [shippingFeeStr, setShippingFeeStr] = useState('3000');
  const [targetQuantityStr, setTargetQuantityStr] = useState('10');
  const [minParticipantsStr, setMinParticipantsStr] = useState('2');
  const [maxParticipantsStr, setMaxParticipantsStr] = useState('5');
  const [deadlineDate, setDeadlineDate] = useState(getDefaultDeadlineDate);
  const [pickupMethod, setPickupMethod] = useState<PickupMethod>('both');
  const [pickupLocation, setPickupLocation] = useState(
    profile?.location || REGION_OPTIONS[0]
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const originalPrice = Math.max(0, Math.round(Number(originalPriceStr) || 0));
  const totalPrice = Math.max(0, Math.round(Number(totalPriceStr) || 0));
  const shippingFee = Math.max(0, Math.round(Number(shippingFeeStr) || 0));
  const targetQuantity = Math.max(1, Math.round(Number(targetQuantityStr) || 1));
  const minParticipants = Math.max(1, Math.round(Number(minParticipantsStr) || 1));
  const maxParticipants = Math.max(1, Math.round(Number(maxParticipantsStr) || 1));

  const estimatedUnitProductPrice = useMemo(
    () => calculateUnitProductPrice(totalPrice, targetQuantity, originalPrice),
    [totalPrice, targetQuantity, originalPrice]
  );

  const estimatedPerPersonAmount = useMemo(
    () =>
      calculateEstimatedUnitAmount(
        totalPrice,
        shippingFee,
        targetQuantity,
        1,
        originalPrice
      ),
    [totalPrice, shippingFee, targetQuantity, originalPrice]
  );

  const discountRate = useMemo(
    () => calculateDiscountRate(originalPrice, estimatedUnitProductPrice),
    [originalPrice, estimatedUnitProductPrice]
  );

  if (!user) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16">
        <div className="max-w-lg mx-auto bg-white rounded-3xl border border-[#263247]/10 p-8 md:p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF9F4] border border-[#263247]/10 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-[#FF6B6B]" />
          </div>
          <h1 className="text-xl font-bold text-[#263247] mb-2">
            공동구매를 개설하려면 로그인이 필요합니다
          </h1>
          <p className="text-sm text-[#8B929D] mb-6">
            로그인 또는 회원가입 후 바로 공동구매 게시글을 등록할 수 있습니다.
          </p>
          <button
            type="button"
            onClick={() => navigate('onboarding', { returnTo: { route: 'create' } })}
            className="w-full py-3.5 px-6 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-sm font-semibold transition-colors"
          >
            로그인 · 회원가입으로 이동
          </button>
        </div>
      </div>
    );
  }

  const validate = (): string | null => {
    if (!title.trim()) return '상품명을 입력해 주세요.';
    if (!description.trim()) return '상품 설명을 입력해 주세요.';
    if (productUrl.trim() && !isSafeHttpUrl(productUrl)) {
      return '상품 URL은 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.';
    }
    if (imageUrl.trim() && !isSafeHttpUrl(imageUrl)) {
      return '상품 이미지 URL은 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.';
    }
    if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
      return '원래 가격은 1원 이상의 정수로 입력해 주세요.';
    }
    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      return '공동구매 총 상품 가격은 1원 이상의 정수로 입력해 주세요.';
    }
    if (!Number.isFinite(shippingFee) || shippingFee < 0) {
      return '배송비는 0원 이상의 정수로 입력해 주세요.';
    }
    if (!Number.isFinite(targetQuantity) || targetQuantity < 1) {
      return '목표 모집 수량은 최소 1개 이상이어야 합니다.';
    }
    if (minParticipants < 1) {
      return '최소 참여 인원은 1명 이상이어야 합니다.';
    }
    if (maxParticipants < minParticipants) {
      return '최대 참여 인원은 최소 참여 인원보다 크거나 같아야 합니다.';
    }
    if (!deadlineDate) {
      return '모집 마감일을 선택해 주세요.';
    }
    const parsedDeadline = new Date(`${deadlineDate}T23:59:59`);
    if (Number.isNaN(parsedDeadline.getTime()) || parsedDeadline.getTime() <= Date.now()) {
      return '모집 마감일은 오늘 이후 날짜로 설정해 주세요.';
    }
    if ((pickupMethod === 'direct' || pickupMethod === 'both') && !pickupLocation.trim()) {
      return '직접 수령이 포함된 경우 수령 장소를 입력해 주세요.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData.user) {
        setFormError('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
        navigate('onboarding', { returnTo: { route: 'create' } });
        return;
      }

      const authUser = userData.user;
      const creatorName =
        profile?.username?.trim() ||
        (authUser.user_metadata?.username as string | undefined) ||
        (authUser.user_metadata?.nickname as string | undefined) ||
        authUser.email?.split('@')[0] ||
        '모아픽 회원';

      const deadlineIso = new Date(`${deadlineDate}T23:59:59`).toISOString();
      const resolvedImageUrl = imageUrl.trim() || null;

      const { data, error } = await supabase
        .from('group_buys')
        .insert({
          title: title.trim(),
          description: description.trim(),
          category,
          product_url: productUrl.trim() || null,
          image_url: resolvedImageUrl,
          original_price_krw: originalPrice,
          total_price_krw: totalPrice,
          shipping_fee_krw: shippingFee,
          target_quantity: targetQuantity,
          current_quantity: 0,
          min_participants: minParticipants,
          max_participants: maxParticipants,
          deadline: deadlineIso,
          pickup_method: pickupMethod,
          pickup_location: pickupLocation.trim() || '전국 택배 발송',
          creator_id: authUser.id,
          creator_name: creatorName,
          status: 'recruiting',
        })
        .select('id')
        .single();

      if (error) {
        console.error('Supabase group_buys insert error:', error);
        const msg = translateSupabaseError(error, '공동구매 등록에 실패했습니다.');
        setFormError(msg);
        showToast('error', msg);
        return;
      }

      await refreshGroupBuys();
      showToast('success', '새로운 공동구매가 성공적으로 등록되었습니다!');
      navigate('detail', { groupBuyId: data.id });
    } catch (err) {
      console.error('Unexpected group_buy insert error:', err);
      const msg = translateSupabaseError(err, '공동구매 등록 중 오류가 발생했습니다.');
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12">
      <button
        type="button"
        onClick={() => navigate('home')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8B929D] hover:text-[#263247] mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>목록으로 돌아가기</span>
      </button>

      <div className="mb-8">
        <p className="text-xs font-semibold text-[#FF6B6B] mb-1.5">
          새 공동구매 제안
        </p>
        <h1 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight">
          공동구매 개설 및 상품 등록
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Column */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-3xl border border-[#263247]/10 p-6 md:p-8 space-y-6"
        >
          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FFF5F5] border border-[#FF6B6B]/40 px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {formError}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-[#263247] mb-1.5">
              상품명 <span className="text-[#FF6B6B]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 스페셜티 에티오피아 예가체프 원두 1kg (200g x 5명 나눔)"
              className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                카테고리 <span className="text-[#FF6B6B]">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GroupBuyCategory)}
                className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                모집 마감일 <span className="text-[#FF6B6B]">*</span>
              </label>
              <input
                type="date"
                required
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#263247] mb-1.5">
              상품 설명 <span className="text-[#FF6B6B]">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="공동구매를 제안하는 이유, 상품 구성, 분배 및 전달 일정을 자세히 적어주세요."
              className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                상품 판매처 URL
              </label>
              <input
                type="url"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                상품 이미지 URL
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="비워두면 카테고리 기본 이미지가 적용됩니다"
                className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
              />
            </div>
          </div>

          {/* Pricing & Quantity */}
          <div className="pt-2 border-t border-[#263247]/8">
            <h2 className="text-base font-bold text-[#263247] mb-4">
              가격 및 모집 수량 설정
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  원래 1개 가격 (원) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={originalPriceStr}
                  onChange={(e) => setOriginalPriceStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  공구 총 상품 가격 (원) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={totalPriceStr}
                  onChange={(e) => setTotalPriceStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  총 배송비 (원) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={shippingFeeStr}
                  onChange={(e) => setShippingFeeStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  목표 모집 수량 (개) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={targetQuantityStr}
                  onChange={(e) => setTargetQuantityStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  최소 참여 인원 (명) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={minParticipantsStr}
                  onChange={(e) => setMinParticipantsStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263247] mb-1.5">
                  최대 참여 인원 (명) <span className="text-[#FF6B6B]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={maxParticipantsStr}
                  onChange={(e) => setMaxParticipantsStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm tabular-nums text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
                />
              </div>
            </div>
          </div>

          {/* Pickup Method & Location */}
          <div className="pt-2 border-t border-[#263247]/8 space-y-4">
            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-2">
                수령 방식 <span className="text-[#FF6B6B]">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { value: 'delivery', label: '택배 배송' },
                    { value: 'direct', label: '직접 수령' },
                    { value: 'both', label: '택배 · 직거래' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPickupMethod(opt.value)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      pickupMethod === opt.value
                        ? 'bg-[#263247] border-[#263247] text-white'
                        : 'bg-[#FFF9F4] border-[#263247]/15 text-[#30343B] hover:border-[#263247]/35'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#263247] mb-1.5">
                수령 장소 / 활동 지역{' '}
                {(pickupMethod === 'direct' || pickupMethod === 'both') && (
                  <span className="text-[#FF6B6B]">*</span>
                )}
              </label>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                placeholder="예: 서울 성동구 성수역 3번 출구 또는 전국 택배"
                className="w-full px-4 py-3 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/50 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>공동구매 등록하기</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="py-3.5 px-5 rounded-xl border border-[#263247]/15 text-sm font-semibold text-[#263247] hover:bg-[#FFF9F4] transition-colors"
            >
              취소
            </button>
          </div>
        </form>

        {/* Live Preview Column */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="bg-white rounded-3xl border border-[#263247]/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-[#263247]/8 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#8B929D]">
                게시글 실시간 미리보기
              </span>
              <span className="text-xs font-semibold text-[#FF6B6B]">
                모집 중
              </span>
            </div>

            <div className="aspect-[4/3] w-full bg-[#F5EBE1] overflow-hidden">
              <ProductImage
                src={imageUrl.trim() || null}
                alt={title.trim() || '공동구매 상품 미리보기'}
                category={category}
              />
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#8B929D]">
                <span className="font-semibold text-[#263247]">{category}</span>
                <span aria-hidden="true">·</span>
                <span>{getPickupMethodLabel(pickupMethod)}</span>
                {pickupLocation && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{pickupLocation}</span>
                  </>
                )}
              </div>

              <h3 className="text-lg font-bold text-[#263247] leading-snug">
                {title.trim() || '상품명을 입력하면 여기에 표시됩니다'}
              </h3>

              <p className="text-sm text-[#30343B]/80 line-clamp-3 leading-relaxed">
                {description.trim() ||
                  '공동구매 상세 설명을 입력하면 참여자에게 보여질 내용이 표시됩니다.'}
              </p>

              <div className="rounded-2xl bg-[#FFF9F4] border border-[#263247]/8 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#8B929D]">
                  <span>원래 가격</span>
                  <span className="line-through tabular-nums">
                    {formatKrw(originalPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#30343B]">1개당 공구 가격</span>
                  <div className="flex items-baseline gap-1.5">
                    {discountRate > 0 && (
                      <span className="text-xs font-bold text-[#FF6B6B] tabular-nums">
                        {discountRate}% 할인
                      </span>
                    )}
                    <span className="font-bold text-[#263247] tabular-nums">
                      {formatKrw(estimatedUnitProductPrice)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-[#8B929D]">
                  <span>총 배송비 (목표 수량 분배)</span>
                  <span className="tabular-nums">{formatKrw(shippingFee)}</span>
                </div>
                <div className="pt-2 border-t border-[#263247]/10 flex items-center justify-between">
                  <span className="text-sm font-bold text-[#263247]">
                    예상 1인 부담 금액 (1개 기준)
                  </span>
                  <span className="text-lg font-extrabold text-[#FF6B6B] tabular-nums">
                    {formatKrw(estimatedPerPersonAmount)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#8B929D] pt-1">
                <span>
                  모집 목표 {targetQuantity}개 ({minParticipants}~{maxParticipants}명)
                </span>
                <span>
                  마감일 {deadlineDate ? formatDateShort(deadlineDate) : '-'}
                </span>
              </div>

              {isSafeHttpUrl(productUrl) && (
                <a
                  href={productUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#263247] hover:text-[#FF6B6B]"
                >
                  <span>원본 상품 링크 확인</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
