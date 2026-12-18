/*
 * 「KRX 금현물 vs 금 ETF vs 골드뱅킹 세후 수익 비교 계산기」 설정 파일
 * ---------------------------------------------------------------
 * 계산 가정(세율·수수료)과 결과 하단 CTA(제휴/관련 글 링크)를 이 파일 하나에서 바꿉니다.
 * 기준: 2026년 한국 세법 · 2026-12-09 KRX 금시장 종가(160,090원/g)
 */
window.GOLD_TAX_CONFIG = {
  version: "2026-12-19",
  asOf: "2026년 세법 · 2026-12-09 KRX 금시장 종가 기준",

  /* 초기 입력값 */
  defaults: {
    amountManwon: 1000,   // 투자금액(만원) — 기본 1,000만원
    returnPct: 20,        // 보유기간 총 예상 수익률(%) — 기본 20%
    years: 3,             // 보유기간(년) — 기본 3년
    etfAccount: "general", // general(일반) | isa | pension(연금저축·IRP)
    withdraw: false       // 실물 인출 비교 토글(기본 꺼짐)
  },

  /* 계산 가정 — 수치를 바꾸면 계산기 전체에 즉시 반영됩니다 */
  assumptions: {
    // 인출 단위 환산: 100g = 16,009,000원 (160,090원/g × 100). 인출 수수료 계산에만 사용
    goldPricePer100g: 16009000,

    // KRX 금현물 계좌 (증권사 온라인)
    krxFeeRoundTripPct: 0.30,      // 매매수수료 왕복 0.30% 가정(편도 0.15% 수준, 부가세 별도)
    krxCustodyAnnualPct: 0.08,     // 보관수수료 연 0.0803%(미래에셋 0.00022%/일, 하나는 0원)
    krxWithdrawVatPct: 10,         // 실물 인출 부가세 10% (평균매입금액 × 10%)
    krxWithdrawFeePer100g: 110000, // 100g 출고·운송 수수료(미래에셋 22,000 + 88,000, VAT 포함)

    // 국내 상장 금현물·선물 ETF
    etfTerPct: 0.17,               // 총보수 연 0.17%(TIGER 0.15% · ACE 0.19% 중간값)
    etfTaxPct: 15.4,               // 일반 계좌 매매차익 배당소득세 15.4% (지방세 포함)
    isaMinYears: 3,                // ISA 의무기간(3년 미만 중도해지 시 일반과세)
    isaExemptAmount: 2000000,      // ISA 일반형 비과세 200만원 (서민형 400만원)
    isaExcessTaxPct: 9.9,          // ISA 비과세 초과분 분리과세 9.9% (지방세 포함)
    pensionPayoutTaxPct: 3.3,      // 연금저축·IRP 수령 시 참고 연금소득세 3.3%(사적연금 최저 구간)

    // 은행 골드뱅킹(금통장)
    goldBankSpreadPct: 1.0,        // 매매기준율 × 1% 스프레드 가정
    goldBankTaxPct: 15.4           // 매매차익 배당소득세 15.4% (지방세 포함)
  },

  /* 결과 하단 전환 CTA 박스 — 제휴 링크·관련 블로그 글로 언제든 교체 */
  cta: {
    enabled: true,
    eyebrow: "다음 단계",
    title: "내 조건에 맞는 증권사 KRX 금현물 계좌·수수료 비교 보기",
    description: "미래에셋 0.165% · 하나 0.22% · 키움 0.33% — 온라인 수수료와 보관수수료를 비교했습니다.",
    buttonText: "증권사 수수료 비교 보기",
    // 비워 두면 버튼이 비활성(링크 준비 중)으로 표시됩니다.
    // 기본값은 현재 공개 중인 KRX 금현물 계좌·수수료 글. 제휴 링크가 준비되면 이 값을 교체하세요.
    url: "https://invest-join.tistory.com/entry/krx-gold-spot-1g-account",
    openInNewTab: true,
    sponsored: false, // true로 바꾸면 '제휴 링크' 라벨과 고지 문구가 붙습니다
    sponsorNote: "이 링크에는 제휴 관계가 있으며, 이를 통해 일정 수수료를 받을 수 있습니다."
  }
};
