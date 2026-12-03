/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { MoapickProvider, useMoapick } from './context/MoapickContext';
import { CreateGroupBuyPage } from './pages/CreateGroupBuyPage';
import { DetailPage } from './pages/DetailPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { MyPage } from './pages/MyPage';
import { OnboardingPage } from './pages/OnboardingPage';

const AppShell: React.FC = () => {
  const { route, navigate, user } = useMoapick();

  const renderPage = () => {
    switch (route) {
      case 'landing':
        return <LandingPage />;
      case 'onboarding':
        return <OnboardingPage />;
      case 'home':
        return <HomePage />;
      case 'create':
        return <CreateGroupBuyPage />;
      case 'detail':
        return <DetailPage />;
      case 'mypage':
        return <MyPage />;
      default:
        return <LandingPage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F4] text-[#30343B]">
      <Navbar />
      <main className="flex-1">{renderPage()}</main>

      <footer className="border-t border-[#263247]/10 bg-white">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-base font-extrabold tracking-tight text-[#263247]">
              MOAPICK
            </span>
            <p className="text-xs text-[#8B929D]">
              혼자 사기엔 부담스럽고, 같이 사면 더 좋으니까.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#8B929D]">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="hover:text-[#263247] transition-colors"
            >
              서비스 소개
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="hover:text-[#263247] transition-colors"
            >
              공동구매 탐색
            </button>
            <button
              type="button"
              onClick={() =>
                user
                  ? navigate('create')
                  : navigate('onboarding', { returnTo: { route: 'create' } })
              }
              className="hover:text-[#263247] transition-colors"
            >
              공동구매 개설
            </button>
            <button
              type="button"
              onClick={() =>
                user
                  ? navigate('mypage')
                  : navigate('onboarding', { returnTo: { route: 'mypage' } })
              }
              className="hover:text-[#263247] transition-colors"
            >
              마이페이지
            </button>
          </div>
        </div>
      </footer>

      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <MoapickProvider>
      <AppShell />
    </MoapickProvider>
  );
}
