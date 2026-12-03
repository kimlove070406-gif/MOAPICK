import { GroupBuy, GroupBuyCategory, GroupBuyStatus, PickupMethod } from '../types/database';

export function formatKrw(amount: number | null | undefined): string {
  const safe = Number.isFinite(amount) ? Math.round(Number(amount)) : 0;
  return `${safe.toLocaleString('ko-KR')}원`;
}

export function formatDateShort(isoString: string | null | undefined): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateInput(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysRemaining(deadline: string | null | undefined): {
  label: string;
  isExpired: boolean;
} {
  if (!deadline) return { label: '기한 미정', isExpired: false };
  const target = new Date(deadline);
  if (Number.isNaN(target.getTime())) return { label: '기한 확인 필요', isExpired: false };

  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  if (diffMs < 0) {
    return { label: '마감됨', isExpired: true };
  }
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) {
    return { label: '오늘 마감', isExpired: false };
  }
  return { label: `D-${diffDays}`, isExpired: false };
}

export function matchesCategory(
  itemCategory: string | null | undefined,
  filterCategory: string | null | undefined
): boolean {
  if (!filterCategory || filterCategory === 'all') return true;
  if (!itemCategory) return false;
  const normalize = (val: string) =>
    val.trim().replace(/\s*공구$/, '').replace(/\s+/g, '');
  return normalize(itemCategory) === normalize(filterCategory);
}

export function getPickupMethodLabel(method: PickupMethod | string | null | undefined): string {
  switch (method) {
    case 'delivery':
    case '택배':
    case '택배 배송':
      return '택배 배송';
    case 'direct':
    case '직거래':
    case '직접 수령':
      return '직접 수령';
    case 'both':
    case '모두':
    case '택배/직거래':
      return '택배 · 직거래 모두';
    default:
      return method && method.trim() ? method : '수령 방식 미정';
  }
}

export function getStatusLabel(status: GroupBuyStatus | string | null | undefined): string {
  switch (status) {
    case 'recruiting':
      return '모집 중';
    case 'recruitment_completed':
      return '모집 완료';
    case 'order_preparing':
      return '주문 준비 중';
    case 'ordered':
      return '주문 완료';
    case 'completed':
      return '진행 완료';
    case 'cancelled':
      return '모집 취소';
    default:
      return '상태 미정';
  }
}

export function getStatusToneClass(status: GroupBuyStatus | string | null | undefined): string {
  switch (status) {
    case 'recruiting':
      return 'text-[#FF6B6B] font-semibold';
    case 'recruitment_completed':
    case 'order_preparing':
    case 'ordered':
      return 'text-[#263247] font-semibold';
    case 'completed':
      return 'text-emerald-700 font-semibold';
    case 'cancelled':
      return 'text-[#8B929D] font-medium';
    default:
      return 'text-[#8B929D]';
  }
}

export function calculateUnitProductPrice(
  totalPriceKrw: number,
  targetQuantity: number,
  originalPriceKrw = 0
): number {
  if (!targetQuantity || targetQuantity <= 1) return totalPriceKrw;
  if (originalPriceKrw > 0 && totalPriceKrw <= originalPriceKrw) {
    return totalPriceKrw;
  }
  if (originalPriceKrw > 0 && totalPriceKrw > originalPriceKrw) {
    return Math.round(totalPriceKrw / targetQuantity);
  }
  return totalPriceKrw;
}

export function calculateEstimatedUnitAmount(
  totalPriceKrw: number,
  shippingFeeKrw: number,
  targetQuantity: number,
  quantity = 1,
  originalPriceKrw = 0
): number {
  const unitPrice = calculateUnitProductPrice(
    totalPriceKrw,
    targetQuantity,
    originalPriceKrw
  );
  const isBulkTotal =
    targetQuantity > 1 && originalPriceKrw > 0 && totalPriceKrw > originalPriceKrw;
  const shippingShare = isBulkTotal
    ? Math.round((shippingFeeKrw / targetQuantity) * quantity)
    : shippingFeeKrw;
  return Math.round(unitPrice * quantity + shippingShare);
}

export function calculateDiscountRate(originalPrice: number, groupBuyUnitPrice: number): number {
  if (!originalPrice || originalPrice <= 0 || groupBuyUnitPrice >= originalPrice) return 0;
  return Math.round(((originalPrice - groupBuyUnitPrice) / originalPrice) * 100);
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function translateSupabaseError(error: unknown, fallback = '요청 처리 중 오류가 발생했습니다.'): string {
  if (!error) return fallback;
  const message =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';

  const lower = message.toLowerCase();

  if (lower.includes('already') || lower.includes('duplicate') || lower.includes('unique')) {
    return '이미 참여한 공동구매이거나 중복된 요청입니다.';
  }
  if (lower.includes('max_participants') || lower.includes('exceed') || lower.includes('full') || lower.includes('정원') || lower.includes('초과')) {
    return '최대 참여 인원 또는 목표 수량을 초과하여 참여할 수 없습니다.';
  }
  if (lower.includes('deadline') || lower.includes('expired') || lower.includes('closed') || lower.includes('마감')) {
    return '모집이 마감되었거나 모집 중인 상태가 아닙니다.';
  }
  if (lower.includes('not recruiting') || lower.includes('recruiting')) {
    return '현재 모집 중인 공동구매만 참여할 수 있습니다.';
  }
  if (lower.includes('invalid login credentials')) {
    return '이메일 또는 비밀번호가 올바르지 않습니다.';
  }
  if (lower.includes('email not confirmed')) {
    return '이메일 인증이 완료되지 않았습니다. 받은 편지함을 확인해 주세요.';
  }
  if (lower.includes('user already registered')) {
    return '이미 가입된 이메일 주소입니다. 로그인해 주세요.';
  }
  if (lower.includes('password should be at least')) {
    return '비밀번호는 최소 6자 이상이어야 합니다.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return '접근 권한이 없거나 로그인이 필요합니다.';
  }
  if (message.trim().length > 0 && /[가-힣]/.test(message)) {
    return message;
  }
  return message ? `${fallback} (${message})` : fallback;
}

export function isGroupBuyJoinable(groupBuy: GroupBuy): {
  joinable: boolean;
  reason?: string;
} {
  if (groupBuy.status !== 'recruiting') {
    return { joinable: false, reason: `${getStatusLabel(groupBuy.status)} 상태입니다.` };
  }
  const { isExpired } = getDaysRemaining(groupBuy.deadline);
  if (isExpired) {
    return { joinable: false, reason: '모집 마감일이 지났습니다.' };
  }
  if (groupBuy.current_quantity >= groupBuy.target_quantity) {
    return { joinable: false, reason: '목표 수량이 모두 채워졌습니다.' };
  }
  return { joinable: true };
}
