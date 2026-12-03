export type GroupBuyCategory =
  | '취향 공구'
  | '대용량 나눔 공구'
  | '우리 동네 공구'
  | '트렌드 공구';

export type PickupMethod = 'delivery' | 'direct' | 'both';

export type GroupBuyStatus =
  | 'recruiting'
  | 'recruitment_completed'
  | 'order_preparing'
  | 'ordered'
  | 'completed'
  | 'cancelled';

export type ParticipationStatus = 'confirmed' | 'cancelled';

export interface GroupBuy {
  id: string;
  title: string;
  description: string;
  category: GroupBuyCategory;
  product_url: string | null;
  image_url: string | null;
  original_price_krw: number;
  total_price_krw: number;
  shipping_fee_krw: number;
  target_quantity: number;
  current_quantity: number;
  min_participants: number;
  max_participants: number;
  deadline: string;
  pickup_method: PickupMethod;
  pickup_location: string | null;
  creator_id: string;
  creator_name: string;
  status: GroupBuyStatus;
  created_at: string;
  updated_at: string;
}

export interface GroupBuyParticipant {
  id: string;
  group_buy_id: string;
  user_id: string;
  quantity: number;
  estimated_amount_krw: number;
  participation_status: ParticipationStatus;
  created_at: string;
  updated_at?: string;
  group_buys?: GroupBuy | null;
}

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  interests: string[];
  location: string | null;
  created_at?: string;
  updated_at?: string;
}

export type AppRoute =
  | 'landing'
  | 'onboarding'
  | 'home'
  | 'create'
  | 'detail'
  | 'mypage';

export const CATEGORIES: GroupBuyCategory[] = [
  '취향 공구',
  '대용량 나눔 공구',
  '우리 동네 공구',
  '트렌드 공구',
];

export const INTEREST_OPTIONS: string[] = [
  '홈카페 · 원두',
  '리빙 · 인테리어',
  '식료품 · 밀키트',
  '뷰티 · 스킨케어',
  '문구 · 데스크테리어',
  '친환경 · 제로웨이스트',
  '반려동물 용품',
  '가전 · 테크',
];

export const REGION_OPTIONS: string[] = [
  '서울 강남구',
  '서울 마포구',
  '서울 성동구',
  '서울 서초구',
  '서울 송파구',
  '서울 용산구',
  '경기 성남시 분당구',
  '경기 수원시',
  '부산 해운대구',
  '전국 택배 선호',
];
