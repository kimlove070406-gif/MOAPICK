import React from 'react';
import { GroupBuy } from '../types/database';
import {
  calculateDiscountRate,
  calculateUnitProductPrice,
  formatKrw,
  getDaysRemaining,
  getPickupMethodLabel,
  getStatusLabel,
  getStatusToneClass,
} from '../utils/format';
import { ProductImage } from './ProductImage';

interface GroupBuyCardProps {
  item: GroupBuy;
  onSelect: (id: string) => void;
  actionLabel?: string;
}

export const GroupBuyCard: React.FC<GroupBuyCardProps> = ({
  item,
  onSelect,
  actionLabel = '상세보기',
}) => {
  const unitPrice = calculateUnitProductPrice(
    item.total_price_krw,
    item.target_quantity,
    item.original_price_krw
  );
  const discountRate = calculateDiscountRate(item.original_price_krw, unitPrice);
  const progressPct =
    item.target_quantity > 0
      ? Math.min(100, Math.round((item.current_quantity / item.target_quantity) * 100))
      : 0;
  const deadlineInfo = getDaysRemaining(item.deadline);

  return (
    <article
      onClick={() => onSelect(item.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item.id);
        }
      }}
      className="group bg-white rounded-2xl border border-[#263247]/8 overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-10px_rgba(38,50,71,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B6B] cursor-pointer"
    >
      <div className="relative aspect-[4/3] w-full bg-[#F7F1EB] overflow-hidden">
        <ProductImage
          groupBuyId={item.id}
          src={item.image_url}
          alt={item.title}
          category={item.category}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-[#8B929D] mb-2">
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-medium text-[#263247]/80">{item.category}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">
              {item.pickup_location || getPickupMethodLabel(item.pickup_method)}
            </span>
          </div>
          <span className={`shrink-0 whitespace-nowrap ${getStatusToneClass(item.status)}`}>
            {getStatusLabel(item.status)}
          </span>
        </div>

        <h3 className="text-[16px] font-semibold text-[#30343B] leading-snug line-clamp-2 min-h-[2.75rem] mb-3">
          {item.title}
        </h3>

        <div className="mb-4 space-y-1">
          <div className="flex items-baseline gap-2">
            {discountRate > 0 && (
              <span className="text-sm font-bold text-[#FF6B6B] tabular-nums">
                {discountRate}%
              </span>
            )}
            <span className="text-lg font-bold text-[#263247] tabular-nums">
              {formatKrw(unitPrice)}
            </span>
            <span className="text-xs text-[#8B929D] line-through tabular-nums">
              {formatKrw(item.original_price_krw)}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#8B929D] tabular-nums">
            <span>배송비 {formatKrw(item.shipping_fee_krw)}</span>
            <span aria-hidden="true">·</span>
            <span>{getPickupMethodLabel(item.pickup_method)}</span>
          </div>
        </div>

        <div className="mt-auto pt-3 border-t border-[#263247]/6">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-[#30343B] tabular-nums">
              모집 {item.current_quantity} / {item.target_quantity}개 ({progressPct}%)
            </span>
            <span
              className={`tabular-nums font-medium ${
                deadlineInfo.isExpired ? 'text-[#8B929D]' : 'text-[#FF6B6B]'
              }`}
            >
              {deadlineInfo.label}
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#FFF1E8] rounded-full overflow-hidden mb-3.5">
            <div
              className="h-full bg-[#FF6B6B] rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(item.id);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#FFF9F4] hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/12 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {actionLabel}
          </button>
        </div>
      </div>
    </article>
  );
};
