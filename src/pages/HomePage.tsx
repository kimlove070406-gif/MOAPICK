import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { GroupBuyCard } from '../components/GroupBuyCard';
import { useMoapick } from '../context/MoapickContext';
import {
  CATEGORIES,
  GroupBuyCategory,
  GroupBuyStatus,
} from '../types/database';
import { getStatusLabel, matchesCategory } from '../utils/format';

const STATUS_FILTER_OPTIONS: { value: 'all' | GroupBuyStatus; label: string }[] = [
  { value: 'all', label: '전체 상태' },
  { value: 'recruiting', label: '모집 중' },
  { value: 'recruitment_completed', label: '모집 완료' },
  { value: 'order_preparing', label: '주문 준비 중' },
  { value: 'ordered', label: '주문 완료' },
  { value: 'completed', label: '진행 완료' },
  { value: 'cancelled', label: '모집 취소' },
];

export const HomePage: React.FC = () => {
  const {
    groupBuys,
    groupBuysLoading,
    groupBuysError,
    refreshGroupBuys,
    exploreCategoryFilter,
    setExploreCategoryFilter,
    navigate,
    user,
    profile,
    realtimeStatus,
    reconnectRealtime,
  } = useMoapick();

  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | GroupBuyStatus>('all');

  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    groupBuys.forEach((item) => {
      if (item.pickup_location && item.pickup_location.trim()) {
        set.add(item.pickup_location.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
  }, [groupBuys]);

  const recommendedGroupBuys = useMemo(() => {
    if (!profile) return [];
    const userInterests = profile.interests ?? [];
    const userLocation = profile.location ?? '';

    const candidates = groupBuys.filter((item) => item.status === 'recruiting');
    if (candidates.length === 0) return [];

    const scored = candidates
      .map((item) => {
        let score = 0;
        if (userInterests.some((interest) => matchesCategory(item.category, interest))) {
          score += 2;
        }
        if (
          userInterests.some(
            (interest) =>
              item.title.includes(interest.split(' ')[0]) ||
              item.description.includes(interest.split(' ')[0])
          )
        ) {
          score += 1;
        }
        if (
          userLocation &&
          item.pickup_location &&
          item.pickup_location.includes(userLocation.split(' ').slice(-1)[0] || userLocation)
        ) {
          score += 1;
        }
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (
          new Date(b.item.created_at).getTime() - new Date(a.item.created_at).getTime()
        );
      });

    return scored.slice(0, 3).map((entry) => entry.item);
  }, [groupBuys, profile]);

  const filteredGroupBuys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return [...groupBuys]
      .filter((item) => {
        if (
          exploreCategoryFilter !== 'all' &&
          !matchesCategory(item.category, exploreCategoryFilter)
        ) {
          return false;
        }
        if (statusFilter !== 'all' && item.status !== statusFilter) {
          return false;
        }
        if (regionFilter !== 'all') {
          if ((item.pickup_location || '').trim() !== regionFilter) {
            return false;
          }
        }
        if (q) {
          const hay = [
            item.title,
            item.description,
            item.category,
            item.pickup_location ?? '',
            item.creator_name,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioritize recruiting items first, then latest created_at
        if (a.status === 'recruiting' && b.status !== 'recruiting') return -1;
        if (a.status !== 'recruiting' && b.status === 'recruiting') return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [groupBuys, exploreCategoryFilter, statusFilter, regionFilter, searchQuery]);

  const handleOpenCreate = () => {
    if (!user) {
      navigate('onboarding', { returnTo: { route: 'create' } });
      return;
    }
    navigate('create');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setExploreCategoryFilter('all');
    setRegionFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12">
      {/* Top Header & Create Action */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#FF6B6B] mb-1.5">
            공동구매 탐색
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-[#263247] tracking-tight">
            {profile?.username
              ? `${profile.username}님을 위한 공동구매 피드`
              : '지금 참여할 수 있는 공동구매'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {realtimeStatus === 'error' && (
            <button
              type="button"
              onClick={reconnectRealtime}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#FF6B6B]/40 text-xs font-semibold text-[#FF6B6B] hover:bg-[#FFF5F5] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>실시간 동기화 재연결</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>공동구매 개설</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-[#263247]/10 p-4 md:p-5 mb-10 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#8B929D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="상품명, 키워드, 동네 이름으로 검색해 보세요"
              aria-label="공동구매 상품 검색"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm text-[#30343B] placeholder:text-[#8B929D] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="지역 필터"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
            >
              <option value="all">모든 지역 · 수령 장소</option>
              {availableRegions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="모집 상태 필터"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | GroupBuyStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#263247]/15 bg-[#FFF9F4]/60 text-sm text-[#30343B] focus:outline-none focus:ring-2 focus:ring-[#FF6B6B] focus:bg-white"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setExploreCategoryFilter('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              exploreCategoryFilter === 'all'
                ? 'bg-[#263247] text-white'
                : 'bg-[#FFF9F4] text-[#30343B] hover:bg-[#263247]/8'
            }`}
          >
            전체
          </button>
          {CATEGORIES.map((cat: GroupBuyCategory) => (
            <button
              key={cat}
              type="button"
              onClick={() => setExploreCategoryFilter(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                exploreCategoryFilter === cat
                  ? 'bg-[#263247] text-white'
                  : 'bg-[#FFF9F4] text-[#30343B] hover:bg-[#263247]/8'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Personalized Recommendations */}
      {user &&
        profile &&
        recommendedGroupBuys.length > 0 &&
        !searchQuery &&
        exploreCategoryFilter === 'all' &&
        statusFilter === 'all' &&
        regionFilter === 'all' && (
          <section className="mb-12">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF6B6B]" />
                <h2 className="text-lg md:text-xl font-bold text-[#263247]">
                  {profile.username}님의 취향 맞춤 추천 공동구매
                </h2>
              </div>
              <span className="text-xs text-[#8B929D] hidden sm:inline">
                관심 분야: {(profile.interests ?? []).join(' · ') || '맞춤 추천'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recommendedGroupBuys.map((item) => (
                <GroupBuyCard
                  key={`rec-${item.id}`}
                  item={item}
                  onSelect={(id) => navigate('detail', { groupBuyId: id })}
                  actionLabel="상세보기 및 참여"
                />
              ))}
            </div>
          </section>
        )}

      {/* Main Group Buys List */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg md:text-xl font-bold text-[#263247]">
              {statusFilter === 'all'
                ? '공동구매 목록'
                : `${getStatusLabel(statusFilter)} 목록`}
            </h2>
            <span className="text-sm font-semibold text-[#8B929D] tabular-nums">
              {filteredGroupBuys.length}건
            </span>
          </div>

          <button
            type="button"
            onClick={refreshGroupBuys}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B929D] hover:text-[#263247] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>새로고침</span>
          </button>
        </div>

        {groupBuysLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((skeleton) => (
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
            <button
              type="button"
              onClick={refreshGroupBuys}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#263247] text-white text-xs font-semibold hover:bg-[#1c2638] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>다시 시도</span>
            </button>
          </div>
        ) : filteredGroupBuys.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#263247]/10 p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF9F4] border border-[#263247]/10 flex items-center justify-center mx-auto mb-4">
              <SlidersHorizontal className="w-5 h-5 text-[#8B929D]" />
            </div>
            <h3 className="text-base font-bold text-[#263247] mb-1.5">
              조건에 맞는 공동구매가 없습니다
            </h3>
            <p className="text-sm text-[#8B929D] mb-6">
              검색어나 필터를 초기화하거나 직접 원하는 공동구매를 열어보세요.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 rounded-xl border border-[#263247]/15 text-xs font-semibold text-[#263247] hover:bg-[#FFF9F4] transition-colors"
              >
                필터 초기화
              </button>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold transition-colors"
              >
                새 공동구매 개설하기
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredGroupBuys.map((item) => (
              <GroupBuyCard
                key={item.id}
                item={item}
                onSelect={(id) => navigate('detail', { groupBuyId: id })}
                actionLabel="공동구매 상세보기"
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
