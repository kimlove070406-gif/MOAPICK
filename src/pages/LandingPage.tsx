import React, { useMemo } from 'react';
import { ArrowRight, RefreshCw, ShoppingBag } from 'lucide-react';
import { GroupBuyCard } from '../components/GroupBuyCard';
import { useMoapick } from '../context/MoapickContext';
import { GroupBuyCategory } from '../types/database';

const CATEGORY_CARDS: {
  name: GroupBuyCategory;
  subtitle: string;
  description: string;
  image: string;
}[] = [
  {
    name: '취향 공구',
    subtitle: 'Curated Taste',
    description: '스페셜티 원두, 인센스, 디자인 문구 등 결이 맞는 사람들과 나누는 취향 아이템',
    image: '/src/assets/images/category_taste_curation_1796302549485.jpg',
  },
  {
    name: '대용량 나눔 공구',
    subtitle: 'Smart Bulk Split',
    description: '1인 가구엔 너무 많은 올리브오일, 세제, 식재료를 소분 비용 부담 없이 함께 구매',
    image: '/src/assets/images/category_bulk_sharing_1796302550162.jpg',
  },
  {
    name: '우리 동네 공구',
    subtitle: 'Local Neighborhood',
    description: '배달비와 최소 주문 금액을 아끼고 같은 동네에서 바로 직거래로 나누는 생활 공구',
    image: '/src/assets/images/category_local_neighborhood_1796302550721.jpg',
  },
  {
    name: '트렌드 공구',
    subtitle: 'Trending Picks',
    description: '지금 가장 주목받는 데스크테리어 조명, 뷰티, 라이프스타일 신상을 공동구매 특가로',
    image: '/src/assets/images/category_trend_pick_1796302550742.jpg',
  },
];

const STEPS: { num: string; title: string; body: string }[] = [
  {
    num: '01.',
    title: '원하는 공구를 찾거나 직접 제안하기',
    body: '탐색 화면에서 진행 중인 공동구매를 둘러보거나, 사고 싶었던 상품 URL과 목표 수량을 입력해 새 공구를 열 수 있습니다.',
  },
  {
    num: '02.',
    title: '참여 수량 선택 후 모집 인원 모으기',
    body: '실시간으로 업데이트되는 모집 수량과 마감일을 확인하고 원하는 수량만큼 참여 신청을 완료합니다.',
  },
  {
    num: '03.',
    title: '목표 달성 후 합리적인 가격으로 수령하기',
    body: '모집이 완료되면 개설자가 주문을 진행하며, 택배 또는 동네 직거래로 부담 없이 상품을 받아볼 수 있습니다.',
  },
];

export const LandingPage: React.FC = () => {
  const {
    groupBuys,
    groupBuysLoading,
    groupBuysError,
    refreshGroupBuys,
    navigate,
    user,
  } = useMoapick();

  const popularRecruiting = useMemo(() => {
    return groupBuys
      .filter((item) => item.status === 'recruiting')
      .sort((a, b) => {
        const ratioA = a.target_quantity > 0 ? a.current_quantity / a.target_quantity : 0;
        const ratioB = b.target_quantity > 0 ? b.current_quantity / b.target_quantity : 0;
        if (ratioB !== ratioA) return ratioB - ratioA;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .slice(0, 6);
  }, [groupBuys]);

  const handleRequestProduct = () => {
    if (!user) {
      navigate('onboarding', { returnTo: { route: 'create' } });
      return;
    }
    navigate('create');
  };

  return (
    <div className="bg-[#FFF9F4]">
      {/* Section 1: Hero */}
      <section className="max-w-[1280px] mx-auto px-5 md:px-8 pt-10 pb-16 md:pt-14 md:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2">
            <p className="text-sm font-semibold text-[#FF6B6B] mb-3 tracking-tight">
              취향·지역·트렌드 기반 소셜 공동구매 플랫폼
            </p>
            <h1 className="text-[clamp(2.1rem,3.6vw,3.25rem)] font-extrabold text-[#263247] leading-[1.2] tracking-tight mb-5">
              혼자 사기엔 부담스럽고,
              <br />
              같이 사면 더 좋으니까.
            </h1>
            <p className="text-base md:text-[17px] text-[#30343B]/85 leading-relaxed max-w-[52ch] mb-8">
              모아픽(MOAPICK)은 대용량 생필품부터 감도 높은 취향 아이템까지,
              필요한 수량만큼 이웃과 취향 메이트가 모여 더 합리적으로 구매하는 소셜 공동구매 서비스입니다.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>공동구매 둘러보기</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRequestProduct}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-white hover:bg-[#263247] text-[#263247] hover:text-white border border-[#263247]/15 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                상품 요청하기
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => navigate('onboarding')}
                  className="inline-flex items-center justify-center px-4 py-3.5 text-sm font-semibold text-[#30343B] hover:text-[#FF6B6B] transition-colors whitespace-nowrap shrink-0"
                >
                  로그인 · 회원가입
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] lg:min-h-[430px] rounded-3xl overflow-hidden bg-[#F5EBE1] border border-[#263247]/8">
              <img
                src="/src/assets/images/hero_moapick_lifestyle_1796302549906.jpg"
                alt="따뜻한 햇살 아래 함께 나누어 구매하는 모아픽 라이프스타일 큐레이션 상품들"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: 3-Step Usage */}
      <section className="border-y border-[#263247]/8 bg-white">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-14 md:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#8B929D] mb-2">
                MOAPICK 이용 가이드
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight">
                누구나 3단계로 시작하는 공동구매
              </h2>
            </div>
            <p className="text-sm text-[#8B929D] max-w-md">
              복잡한 정산이나 중개 수수료 없이, 원하는 상품 링크 하나로 바로 모집을 시작할 수 있습니다.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="p-6 rounded-2xl bg-[#FFF9F4] border border-[#263247]/8"
              >
                <span className="inline-block text-lg font-extrabold text-[#FF6B6B] tabular-nums mb-3">
                  {step.num}
                </span>
                <h3 className="text-lg font-bold text-[#263247] mb-2 leading-snug">
                  {step.title}
                </h3>
                <p className="text-sm text-[#30343B]/80 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: 4 Categories */}
      <section className="max-w-[1280px] mx-auto px-5 md:px-8 py-14 md:py-18">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
          <div>
            <p className="text-xs font-semibold text-[#8B929D] mb-2">
              카테고리별 공동구매
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight">
              지금 내 생활에 필요한 공구 찾기
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('home', { category: 'all' })}
            className="text-sm font-semibold text-[#263247] hover:text-[#FF6B6B] inline-flex items-center gap-1.5 transition-colors self-start md:self-auto"
          >
            <span>전체 카테고리 보기</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {CATEGORY_CARDS.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => navigate('home', { category: cat.name })}
              className="group text-left bg-white rounded-2xl border border-[#263247]/8 overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-10px_rgba(38,50,71,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B6B]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#F5EBE1]">
                <img
                  src={cat.image}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-[#8B929D] mb-1">
                  {cat.subtitle}
                </p>
                <h3 className="text-base font-bold text-[#263247] group-hover:text-[#FF6B6B] transition-colors mb-1.5">
                  {cat.name}
                </h3>
                <p className="text-xs text-[#30343B]/75 leading-relaxed line-clamp-2">
                  {cat.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Section 4: Live Recruiting Products from Supabase */}
      <section className="max-w-[1280px] mx-auto px-5 md:px-8 pb-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
          <div>
            <p className="text-xs font-semibold text-[#FF6B6B] mb-2">
              실시간 모집 현황
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight">
              현재 모집 중인 인기 공동구매
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#263247] hover:text-[#FF6B6B] transition-colors self-start md:self-auto"
          >
            <span>더 많은 공구 보기</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {groupBuysLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white rounded-2xl border border-[#263247]/8 overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#F5EBE1]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/3 bg-[#F5EBE1] rounded" />
                  <div className="h-5 w-4/5 bg-[#F5EBE1] rounded" />
                  <div className="h-6 w-1/2 bg-[#F5EBE1] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : groupBuysError ? (
          <div className="bg-white rounded-2xl border border-[#263247]/10 p-10 text-center">
            <p className="text-sm font-semibold text-[#263247] mb-2">
              {groupBuysError}
            </p>
            <p className="text-xs text-[#8B929D] mb-5">
              데이터베이스 연결 상태를 확인한 뒤 다시 불러와 주세요.
            </p>
            <button
              type="button"
              onClick={refreshGroupBuys}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#263247] text-white text-xs font-semibold hover:bg-[#1c2638] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>다시 불러오기</span>
            </button>
          </div>
        ) : popularRecruiting.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#263247]/10 p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF9F4] border border-[#263247]/10 flex items-center justify-center mx-auto mb-4">
              <ShoppingBag className="w-5 h-5 text-[#FF6B6B]" />
            </div>
            <h3 className="text-base font-bold text-[#263247] mb-1.5">
              아직 모집 중인 공동구매가 없습니다
            </h3>
            <p className="text-sm text-[#8B929D] mb-6">
              가장 먼저 갖고 싶던 상품을 등록하고 함께 구매할 사람들을 모아보세요.
            </p>
            <button
              type="button"
              onClick={handleRequestProduct}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-sm font-semibold transition-colors"
            >
              첫 공동구매 개설하기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {popularRecruiting.map((item) => (
              <GroupBuyCard
                key={item.id}
                item={item}
                onSelect={(id) => navigate('detail', { groupBuyId: id })}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
