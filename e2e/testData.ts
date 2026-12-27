// 테스트 DB 기본 데이터 — e2e/db/supabase/seed.sql 과 값을 맞춘다
export const PASSWORD = "E2eTest1234!";
export const OWNER = { email: "owner@e2e.test", name: "테스트사장", state: "e2e/.auth/owner.json" };
export const OPERATOR = { email: "operator@e2e.test", name: "테스트운영자", state: "e2e/.auth/operator.json" };
export const STORE = {
  slug: "e2e-shop",
  name: "테스트꽃집",
  products: ["테스트 장미 꽃다발", "테스트 튤립 꽃다발", "테스트 꽃바구니"],
  hiddenProduct: "테스트 숨김 상품",
  firstProductId: "44444444-0000-0000-0000-000000000001",
};

/** 로그인 후 상황별 계정 — seed.sql 5번 */
export const CASES = {
  trial: { email: "trial@e2e.test", slug: "e2e-trial" },
  expired: { email: "expired@e2e.test", slug: "e2e-expired", name: "만료꽃집" },
  noname: { email: "noname@e2e.test", slug: "e2e-noname" },
  suspended: { email: "suspended@e2e.test", slug: "e2e-suspended", reason: "테스트 정지" },
  twofa: { email: "twofa@e2e.test", slug: "e2e-twofa" },
  unconfirmed: { email: "unconfirmed@e2e.test" },
  /** 로그인한 뒤 테스트 중에 정지시키는 계정 */
  tobesuspended: { email: "tobesuspended@e2e.test", slug: "e2e-tobesuspended" },
};
