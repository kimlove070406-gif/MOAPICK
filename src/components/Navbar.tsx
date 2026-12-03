import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useMoapick } from '../context/MoapickContext';
import { AppRoute } from '../types/database';

export const Navbar: React.FC = () => {
  const { route, navigate, user, profile } = useMoapick();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (target: AppRoute) => {
    setMobileMenuOpen(false);
    if ((target === 'create' || target === 'mypage') && !user) {
      navigate('onboarding', { returnTo: { route: target } });
      return;
    }
    navigate(target);
  };

  const navItems: { label: string; target: AppRoute }[] = [
    { label: '소개', target: 'landing' },
    { label: '공구 탐색', target: 'home' },
    { label: '공구 열기', target: 'create' },
    { label: '마이페이지', target: 'mypage' },
  ];

  const primaryLabel = user ? profile?.username || '내 공구함' : '로그인 / 시작하기';

  return (
    <header className="sticky top-0 z-40 bg-[#FFF9F4]/95 backdrop-blur-md border-b border-[#263247]/10">
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="text-xl font-extrabold tracking-tight text-[#263247] hover:text-[#FF6B6B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B6B] rounded-md px-1"
        >
          MOAPICK
        </button>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#30343B]">
          {navItems.map((item) => {
            const isActive =
              route === item.target ||
              (item.target === 'home' && route === 'detail');
            return (
              <button
                key={item.target}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B6B] rounded ${
                  isActive
                    ? 'text-[#FF6B6B] font-semibold'
                    : 'text-[#30343B] hover:text-[#FF6B6B]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-0.5 bg-[#FF6B6B]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (user) {
                navigate('mypage');
              } else {
                navigate('onboarding');
              }
            }}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#FF6B6B] hover:bg-[#F25757] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 max-w-[160px] truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#263247]"
          >
            {primaryLabel}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#263247]/15 text-[#263247] hover:bg-white transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#263247]/10 bg-white px-5 py-4 space-y-2">
          {navItems.map((item) => {
            const isActive = route === item.target;
            return (
              <button
                key={item.target}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#FFF9F4] text-[#FF6B6B] font-semibold'
                    : 'text-[#30343B] hover:bg-[#FFF9F4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#263247]/8">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate(user ? 'mypage' : 'onboarding');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF6B6B] text-white text-sm font-semibold"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
