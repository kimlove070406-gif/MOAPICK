import React, { useEffect, useState } from 'react';
import { ImageOff, Package } from 'lucide-react';
import { GroupBuyCategory } from '../types/database';
import { isSafeHttpUrl } from '../utils/format';

interface ProductImageProps {
  groupBuyId?: string | null;
  src: string | null | undefined;
  alt: string;
  category?: GroupBuyCategory | string;
  className?: string;
  compact?: boolean;
}

/**
 * 1:1 exact product image mapping ONLY for the initial seeded Supabase rows
 * whose `image_url` column is NULL. Each ID maps strictly to its own product
 * asset so no two products ever share an unrelated or duplicated photo.
 */
const SEEDED_PRODUCT_PHOTOS: Record<string, string> = {
  'c163aa9d-fa5e-48dd-a353-2ac3fc00b6c6':
    '/src/assets/images/product_character_keyring_1796303313467.jpg', // 인기 캐릭터 키링 공동구매
  '4270ecfb-4113-494a-96e5-ea60b8bba002':
    '/src/assets/images/product_bulk_bodywash_1796303314117.jpg', // 대용량 바디워시 나눔 공구
  '5807039f-5bc2-4ed1-aea7-54d3f92e1b53':
    '/src/assets/images/product_trend_dessert_1796303313522.jpg', // SNS 인기 디저트 공동구매
  '7ebb67a0-90a7-4e85-a912-c4e7e64278df':
    '/src/assets/images/product_stationery_kit_1796303314809.jpg', // 감성 문구 다꾸 세트
  '7e73f4db-8be9-4c51-b917-668e29fe123c':
    '/src/assets/images/product_minimal_tumbler_1796303315040.jpg', // 인기 브랜드 텀블러 공동구매
  '62652a12-e9bd-41d3-a410-24669b918456':
    '/src/assets/images/product_art_goods_1796303316428.jpg', // 취미용 아트 굿즈 공동구매
};

const SEEDED_SOCKS_ID = '840aee64-051b-43f3-aebd-6bd838401fc6'; // 데일리 베이직 양말 세트
const SEEDED_HOUSEHOLD_ID = '66679be7-f62b-4f28-b6e7-c69e4383f37b'; // 우리 동네 생활용품 묶음 공구

const SocksProductArtwork: React.FC = () => (
  <svg
    viewBox="0 0 400 300"
    className="w-full h-full object-cover"
    role="img"
    aria-label="데일리 베이직 양말 세트 상품 일러스트"
  >
    <defs>
      <linearGradient id="socksBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FAF3EB" />
        <stop offset="100%" stopColor="#EFE4D8" />
      </linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#socksBg)" />
    <ellipse cx="200" cy="242" rx="135" ry="18" fill="#263247" opacity="0.08" />
    {/* Sock 1 - Cream */}
    <g transform="translate(88, 66)">
      <path
        d="M16 12 C16 5, 22 0, 29 0 L57 0 C64 0, 70 5, 70 12 L70 112 C70 132, 88 138, 102 146 C112 152, 114 166, 106 174 C98 182, 82 180, 66 172 L30 154 C20 148, 16 138, 16 122 Z"
        fill="#FFFFFF"
        stroke="#D8CCC0"
        strokeWidth="2"
      />
      <rect x="16" y="14" width="54" height="16" rx="2" fill="#E8DFD5" />
      <line x1="26" y1="4" x2="26" y2="30" stroke="#D2C5B8" strokeWidth="1.5" />
      <line x1="38" y1="4" x2="38" y2="30" stroke="#D2C5B8" strokeWidth="1.5" />
      <line x1="50" y1="4" x2="50" y2="30" stroke="#D2C5B8" strokeWidth="1.5" />
      <line x1="60" y1="4" x2="60" y2="30" stroke="#D2C5B8" strokeWidth="1.5" />
    </g>
    {/* Sock 2 - Navy */}
    <g transform="translate(160, 56)">
      <path
        d="M16 12 C16 5, 22 0, 29 0 L57 0 C64 0, 70 5, 70 12 L70 118 C70 138, 88 144, 102 152 C112 158, 114 172, 106 180 C98 188, 82 186, 66 178 L30 160 C20 154, 16 144, 16 128 Z"
        fill="#263247"
      />
      <rect x="16" y="14" width="54" height="14" rx="2" fill="#374762" />
      <path d="M70 116 C56 116, 46 128, 46 144 L66 154 C68 142, 70 130, 70 116 Z" fill="#1D2738" />
    </g>
    {/* Sock 3 - Coral */}
    <g transform="translate(232, 72)">
      <path
        d="M16 12 C16 5, 22 0, 29 0 L57 0 C64 0, 70 5, 70 12 L70 108 C70 128, 88 134, 102 142 C112 148, 114 162, 106 170 C98 178, 82 176, 66 168 L30 150 C20 144, 16 134, 16 118 Z"
        fill="#FF6B6B"
      />
      <rect x="16" y="14" width="54" height="14" rx="2" fill="#F28585" />
      <rect x="14" y="72" width="58" height="22" rx="4" fill="#FFF9F4" stroke="#E8DCD0" strokeWidth="1.5" />
      <text x="43" y="87" textAnchor="middle" fontSize="9" fontWeight="700" fill="#263247">
        DAILY
      </text>
    </g>
  </svg>
);

const HouseholdBundleArtwork: React.FC = () => (
  <svg
    viewBox="0 0 400 300"
    className="w-full h-full object-cover"
    role="img"
    aria-label="우리 동네 생활용품 묶음 공구 상품 일러스트"
  >
    <defs>
      <linearGradient id="homeBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#F5F2EC" />
        <stop offset="100%" stopColor="#E9E3D8" />
      </linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#homeBg)" />
    <ellipse cx="200" cy="246" rx="145" ry="18" fill="#263247" opacity="0.08" />
    {/* Liquid Detergent Bottle */}
    <g transform="translate(88, 62)">
      <rect x="26" y="0" width="28" height="16" rx="4" fill="#263247" />
      <path
        d="M14 28 C14 20, 22 16, 40 16 C58 16, 66 20, 66 28 L76 58 L76 168 C76 176, 70 182, 62 182 L18 182 C10 182, 4 176, 4 168 L4 58 Z"
        fill="#FFFFFF"
        stroke="#D4CCC0"
        strokeWidth="2"
      />
      <rect x="12" y="74" width="56" height="72" rx="8" fill="#FFF9F4" stroke="#E5DDD0" strokeWidth="1.5" />
      <circle cx="40" cy="104" r="14" fill="#FFD166" opacity="0.85" />
      <rect x="22" y="126" width="36" height="6" rx="3" fill="#263247" opacity="0.7" />
    </g>
    {/* Minimalist Tissue Box */}
    <g transform="translate(178, 126)">
      <path d="M26 24 C20 6, 38 0, 50 10 C60 2, 74 8, 68 24 Z" fill="#FFFFFF" stroke="#E0D8CC" strokeWidth="1.5" />
      <rect x="4" y="24" width="112" height="94" rx="12" fill="#263247" />
      <rect x="34" y="28" width="52" height="8" rx="4" fill="#FFF9F4" opacity="0.3" />
      <rect x="18" y="54" width="84" height="44" rx="6" fill="#33425C" />
    </g>
    {/* Folded Cotton Towels & Sponge */}
    <g transform="translate(262, 166)">
      <rect x="0" y="34" width="66" height="22" rx="8" fill="#FF6B6B" />
      <rect x="4" y="14" width="62" height="22" rx="8" fill="#FFD166" />
      <rect x="8" y="-4" width="54" height="20" rx="7" fill="#FFFFFF" stroke="#D9D1C5" strokeWidth="1.5" />
    </g>
  </svg>
);

export const ProductImage: React.FC<ProductImageProps> = ({
  groupBuyId,
  src,
  alt,
  category,
  className = '',
  compact = false,
}) => {
  const [hasError, setHasError] = useState(false);

  // Reset error state whenever src or groupBuyId changes (e.g., creator updated image_url)
  useEffect(() => {
    setHasError(false);
  }, [src, groupBuyId]);

  const trimmedSrc = typeof src === 'string' ? src.trim() : '';
  const hasExplicitUrl = trimmedSrc.length > 0;
  const isValidExplicitUrl = hasExplicitUrl && isSafeHttpUrl(trimmedSrc);

  // 1. If database has an explicit image_url, render it directly.
  //    If it is invalid or fails to load, NEVER show another product's photo.
  if (hasExplicitUrl) {
    if (isValidExplicitUrl && !hasError) {
      return (
        <img
          src={trimmedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setHasError(true)}
          className={`w-full h-full object-cover ${className}`}
        />
      );
    }

    return (
      <div
        className={`w-full h-full bg-[#F5EFE9] flex flex-col items-center justify-center p-3 text-center select-none ${className}`}
      >
        <ImageOff
          className={`${compact ? 'w-5 h-5 mb-1' : 'w-7 h-7 mb-2'} text-[#8B929D]`}
          strokeWidth={1.75}
        />
        {!compact && (
          <>
            <span className="text-xs font-semibold text-[#30343B] line-clamp-1 max-w-[200px]">
              {alt}
            </span>
            <span className="text-[11px] text-[#8B929D] mt-0.5">
              이미지를 불러올 수 없습니다
            </span>
          </>
        )}
      </div>
    );
  }

  // 2. If database `image_url` is NULL/empty, check 1:1 exact seeded product visual map
  if (groupBuyId && SEEDED_PRODUCT_PHOTOS[groupBuyId] && !hasError) {
    return (
      <img
        src={SEEDED_PRODUCT_PHOTOS[groupBuyId]}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  if (groupBuyId === SEEDED_SOCKS_ID) {
    return <SocksProductArtwork />;
  }

  if (groupBuyId === SEEDED_HOUSEHOLD_ID) {
    return <HouseholdBundleArtwork />;
  }

  // 3. For any user-created post without `image_url`, display a clean unified no-image state
  return (
    <div
      className={`w-full h-full bg-gradient-to-br from-[#FAF3EB] to-[#F1E8DE] flex flex-col items-center justify-center p-4 text-center select-none ${className}`}
    >
      <div
        className={`${
          compact ? 'w-9 h-9 rounded-xl' : 'w-12 h-12 rounded-2xl mb-2.5'
        } bg-white/85 border border-[#263247]/8 flex items-center justify-center`}
      >
        <Package
          className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#8B929D]`}
          strokeWidth={1.75}
        />
      </div>
      {!compact && (
        <>
          <span className="text-xs font-semibold text-[#263247] line-clamp-2 max-w-[210px]">
            {alt}
          </span>
          <span className="text-[11px] text-[#8B929D] mt-1">
            {category ? `${category} · ` : ''}등록된 상품 이미지 없음
          </span>
        </>
      )}
    </div>
  );
};
