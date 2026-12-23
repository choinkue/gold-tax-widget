# 🧮 KRX 금현물 vs 금 ETF vs 골드뱅킹 세후 수익 비교 계산기

> **2026-12-21 · 4060 초심플 UI 개편**: 글씨를 크게(본문 18px·입력 52px·결론 30~40px), 입력은 꼭 필요한 2~3개만 남기고 원터치 프리셋·쉬운 말·한 줄 결론을 넣었습니다. 계산 로직(`calcAll` 등)과 config·iframe 높이 postMessage 계약은 그대로입니다.

「투자탐험가」(invest-join.tistory.com) 본문에 5줄 이하 iframe으로 임베드하는 초소형 수익화 위젯.
외부 API·외부 라이브러리·외부 폰트 요청 없이 **클라이언트 JS만으로 즉시(1회 평균 0.004ms) 계산**합니다.

- 기준: **2026년 한국 세법 · 2026-12-09 KRX 금시장 종가(160,090원/g)**
- 제작·검증일: 2026-12-19 · GitHub Pages 배포: 2026-12-19 (https://choinkue.github.io/gold-tax-widget/widget.html, HTTP 200 확인. 티스토리/네이버 로그인 없음)

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `widget.html` | 위젯 화면(마크업+CSS 내장). `config.js`→`widget.js` 순으로 로드 |
| `widget.js` | 계산 핵심(`calcAll`) + 화면 렌더 + iframe 높이 `postMessage`. UMD라 Node에서도 `require` 가능 |
| `config.js` | **설정 파일** — 계산 가정(세율·수수료)과 결과 하단 CTA(제휴/관련 글 링크)를 여기서 교체 |
| `embed_snippet.html` | 티스토리 HTML 블록에 붙여넣을 **3줄** iframe 임베드 코드(높이 자동 조절 스크립트 포함) |
| `test_widget.py` | 자동 검증(계산 단위 테스트 + 브라우저 UI + 모바일 가로 넘침 + iframe + 외부 요청 0건 + 속도) |
| `test_report.txt` | 최종 테스트 실행 기록 (**127/127 PASS**) |
| `shots/` | 미리보기 스크린샷(320·360·390·720·760px, 실물 인출 ON, 임베드 하네스) |
| `index.html` | `widget.html`과 동일한 내용의 진입점(`https://choinkue.github.io/gold-tax-widget/`) |

> 이 GitHub 저장소(`choinkue/gold-tax-widget`)에는 `widget.html`·`index.html`·`widget.js`·`config.js`·`embed_snippet.html`·`README.md`만 올라가 있습니다. `test_widget.py`·`test_report.txt`·`shots/`는 로컬 작업 폴더(`work/gold_tax_widget/`)에만 있습니다.

## 미리보기

- 기본 상태(360px): `shots/preview_360_default.png`
- 실물 인출 토글 ON(360px): `shots/preview_360_withdraw.png` — 순위가 뒤집히는 장면
- 데스크톱 3열(760px): `shots/widget_desktop_760px.png`
- 최소 폭 320px: `shots/widget_320px.png`

로컬에서 바로 열어 보려면 `widget.html`을 브라우저로 열면 됩니다(서버·인터넷 불필요).

## 기능

- **입력**: 투자금액(만원, 기본 1,000) · 보유기간 총 예상 수익률(%, 기본 20) · 보유기간(년, 기본 3)
- **선택**: 금 ETF 계좌 — `일반 계좌` / `ISA` / `연금저축·IRP` · **실물 인출 비교 토글**(KRX 금현물 100g 인출 시 부가세 10% + 인출 수수료)
- **3종 자동 비교**
  - **KRX 금현물 계좌**: 매매차익 양도·배당소득세 0원(비과세, 금융소득종합과세 제외). 증권사 온라인 수수료 왕복 0.30% 가정 + 보관수수료 연 0.08% 가정. **실물 인출 때만** 평균매입금액의 10% 부가세 + 100g 단위 인출 수수료(기본 110,000원/100g)
  - **국내 상장 금현물·선물 ETF**: 일반 계좌 매매차익 배당소득세 15.4% / ISA 일반형 비과세 200만원·초과분 9.9% 분리과세(의무기간 3년 미달 시 일반과세 15.4%) / 연금저축·IRP 과세이연(수령 시 연금소득세 3.3~5.5% 참고 표시). 총보수 연 0.17% 가정, 실물 인출 불가
  - **은행 골드뱅킹(금통장)**: 매매차익 배당소득세 15.4% + 매매기준율×1% 스프레드 가정
- **결과 화면**
  - 요약 타일 3개: `세후 실수령액 1위` · `세금 차이(최대 − 최소, 원)` · `1위와 꼴찌 차이(원)`
  - 상품 카드 3장: 세후 실수령액(원), 1위 대비 차이 배지, 막대 그래프(세후 수익금 기준), 세금·수수료 내역과 산출 근거 문구
  - 계산 가정·주의사항 박스 (config.js 값으로 자동 생성)
  - **전환 CTA 박스**: "내 조건에 맞는 증권사 KRX 금현물 계좌·수수료 비교 보기" — `config.js`의 `cta.url`로 교체

### 기본값(1,000만원 · 20% · 3년 · 일반 계좌 · 인출 안 함) 계산 결과

| 상품 | 세금 | 수수료·비용 | 세후 실수령액 | 1위 대비 |
| --- | ---: | ---: | ---: | ---: |
| KRX 금현물 계좌 | 0원 (비과세) | 54,000원 | **11,946,000원** | 1위 |
| 금 ETF (일반 계좌) | 300,146원 (15.4%) | 51,000원 | 11,648,854원 | −297,146원 |
| 은행 골드뱅킹 | 292,600원 (15.4%) | 100,000원 | 11,607,400원 | −338,600원 |

- 세금 차이(최대−최소): **300,146원**
- 실물 인출 토글을 켜면(KRX 부가세 1,000,000원): KRX 10,946,000원으로 **꼴찌로 뒤집히고** 금 ETF(일반)가 1위가 됩니다.
  → "금현물은 꺼낼 때만 세금이 붙는다"는 글의 핵심 메시지가 숫자로 드러나는 구조입니다.
- 2,000만원·1년 인출 시: 부가세 2,000,000원 + 인출 수수료 110,000원(100g×1개) → KRX 21,814,000원.

## 티스토리 임베드 방법

1. `embed_snippet.html`의 `src`는 이미 배포 주소(`https://choinkue.github.io/gold-tax-widget/widget.html`)로 설정돼 있습니다. 파일 내용을 그대로 복사하면 됩니다.
2. 티스토리 글 편집기 **HTML 모드**에서 위젯을 넣을 위치에 통째로 붙여넣습니다(3줄, 5줄 이하).
3. 위젯이 렌더링 후 `postMessage({type:'gold-tax-widget:height', height})`로 자기 높이를 보내면, 스니펫이 iframe 높이를 그 값으로 맞춥니다(모바일·데스크톱·토글 변화 모두 재조절, 1,710px 내외).

> 티스토리 로그인·본문 수정은 아직 하지 않았습니다. 기존 발행 글 수정은 발행 후 수정 금지 원칙(§36·§37)에 따라 새 글/예약 글에만 넣거나, 조인규 측 승인 뒤 **다음 1회 로그인 묶음**에서 처리하세요.

## 배포(GitHub Pages) — 완료

- 저장소: https://github.com/choinkue/gold-tax-widget (공개)
- 배포 주소: https://choinkue.github.io/gold-tax-widget/widget.html (진입점: https://choinkue.github.io/gold-tax-widget/)
- Pages 설정: `main` 브랜치 / `(root)` · HTTPS 강제 · 2026-12-19 배포 빌드 성공, `widget.html`·`config.js`·`widget.js` 모두 HTTP 200·로컬 파일과 동일 확인
- `widget.html`·`index.html`·`widget.js`·`config.js`·`embed_snippet.html`·`README.md`만 저장소 루트에 올라가 있습니다.
- `test_widget.py` 재실행은 배포 없이 `python3 test_widget.py`로 언제든 가능합니다.
- `config.js`를 고쳐 GitHub에 푸시하면 Pages가 자동으로 다시 빌드해 위젯 주소에 반영됩니다.

## 설정 (`config.js`) 교체 가이드

```js
window.GOLD_TAX_CONFIG = {
  defaults: { amountManwon: 1000, returnPct: 20, years: 3, etfAccount: "general", withdraw: false },
  assumptions: { /* 세율·수수료 가정 — 아래 표 참고 */ },
  cta: {
    enabled: true,
    eyebrow: "다음 단계",
    title: "내 조건에 맞는 증권사 KRX 금현물 계좌·수수료 비교 보기",
    description: "미래에셋 0.165% · 하나 0.22% · 키움 0.33% — 온라인 수수료와 보관수수료를 비교했습니다.",
    buttonText: "증권사 수수료 비교 보기",
    url: "https://invest-join.tistory.com/entry/krx-gold-spot-1g-account", // ← 제휴/관련 글 URL로 교체
    openInNewTab: true,
    sponsored: false,   // true면 제목 옆 '제휴 링크' 라벨 + sponsorNote 고지 표시, rel에 sponsored 추가
    sponsorNote: "이 링크에는 제휴 관계가 있으며, 이를 통해 일정 수수료를 받을 수 있습니다."
  }
};
```

- `cta.url`을 비우면 버튼이 비활성(링크 준비 중) 상태로 표시됩니다. `cta.enabled = false`면 CTA 박스 자체가 숨습니다.
- 기본 URL은 현재 공개 중인 「KRX 금현물 계좌, 부가세 0원 조건」 글(`#171`, 2026-12-19 HTTP 200 확인)입니다. 제휴 링크가 준비되면 `url`과 `sponsored`만 바꾸면 됩니다.
- 공정위 표시광고 기준상 제휴 링크에는 대가 관계 고지를 함께 두는 것이 안전합니다(`sponsored: true` → 자동 고지).
- `assumptions`의 수치를 바꾸면 계산·문구·하단 가정 박스에 모두 즉시 반영됩니다(예: 총보수 인하, 수수료 변경).

### 계산 가정과 출처 (2026-12-19 기준)

| 항목 | 기본값 | config 키 | 근거 |
| --- | --- | --- | --- |
| KRX 장내 세제 | 비과세 | (고정) | KRX 금시장: 부가세 장내거래 면제, 양도·배당소득 비과세, 금융소득종합과세 대상 아님 |
| KRX 매매수수료 | 왕복 0.30% | `krxFeeRoundTripPct` | 미래에셋 온라인 0.15%(VAT 포함 0.165%)·하나 0.2%(0.22%)·키움 0.3%(0.33%) → 편도 0.15% 수준 가정 |
| KRX 보관수수료 | 연 0.08% | `krxCustodyAnnualPct` | 미래에셋 0.00022%/일(VAT 포함) × 365 ≈ 0.0803%, 하나는 0원 |
| 실물 인출 부가세 | 평균매입금액의 10% | `krxWithdrawVatPct` | KRX·증권사 안내(평균단가×수량의 10%) |
| 인출 수수료 | 110,000원/100g | `krxWithdrawFeePer100g` | 미래에셋 출고 22,000 + 내륙 운송 88,000(VAT 포함), 100g·1kg 동일 |
| 100g 환산가 | 16,009,000원 | `goldPricePer100g` | 2026-12-09 KRX 종가 160,090원/g × 100 (인출 단위 개수 계산용) |
| 금 ETF 총보수 | 연 0.17% | `etfTerPct` | TIGER KRX금현물 0.15% · ACE KRX금현물 0.19% 중간값 |
| ETF 일반계좌 세율 | 15.4% | `etfTaxPct` | 국내 상장 기타 ETF 매매차익 배당소득세(지방세 포함) |
| ISA | 200만원 비과세, 초과 9.9%, 의무 3년 | `isaExemptAmount`·`isaExcessTaxPct`·`isaMinYears` | ISA 일반형 기준(서민형 400만원) |
| 연금저축 수령 세율 | 3.3% (참고) | `pensionPayoutTaxPct` | 사적연금 연금소득세 3.3~5.5%(중도해지 16.5%) |
| 골드뱅킹 스프레드 | 1.0% | `goldBankSpreadPct` | KRX 금시장 상품비교표의 통장거래 스프레드(매매기준율×1%) |
| 골드뱅킹 세율 | 15.4% | `goldBankTaxPct` | 매매차익 배당소득세(지방세 포함), 금융소득종합과세 대상 |

**계산 순서**: 세전 평가금액 `V = 투자원금 × (1 + 수익률)` → 상품별 수수료 차감 → 과세 차감 → 세후 실수령액. 예상 수익률은 세금·수수료 차감 전 금값 상승률(보유기간 누적)입니다.

## 검증 결과 (2026-12-19, `test_report.txt`)

```
RESULT: 127/127 PASS · ALL PASS
```

- **계산 단위 테스트 8개 시나리오**: ① 비과세(기본값) ② 15.4% 과세율 정확성 ③ 실물 인출 부가세 10%+인출 수수료(2,000만원·1년, 100g 미만 포함) ④ ISA(비과세 한도 초과 9.9%, 의무기간 3년 미달 일반과세) ⑤ 연금저축 과세이연 ⑥ 손실(-30%) ⑦ 0원 입력(NaN 없음) ⑧ 가정값 주입(config)
- **브라우저 UI**: 기본값 표시, 금액/수익률/기간 입력, 실물 인출 토글(순위 뒤집힘·상세 문구), ISA/연금저축/일반계좌 전환, CTA 링크·제휴 라벨·비활성·숨김 모두 PASS
- **가로 넘침 0건**: 320px·360px·390px·720px × (기본·인출 ON·ISA) 전부 `scrollWidth == viewport`, 넘친 요소 0개
- **iframe 임베드**: `embed_snippet.html` 3줄(5줄 이하). 하네스에서 iframe 높이가 위젯 내용 높이와 일치(1,791px = 1,791px), 토글 후 재조절(1,808px = 1,808px)
- **외부 요청 0건**: 로컬 `widget.html`·`config.js`·`widget.js` 3개 파일만 요청
- **속도**: `calcAll` 1회 평균 **0.0039ms**(2,000회 7.9ms), 입력→계산→화면 갱신 **1.2ms**
- **안정성**: 브라우저 콘솔·페이지 오류 0건, `config.js`가 로드되지 않아도 내장 기본값으로 계산(CTA만 비활성)

재실행: `python3 test_widget.py` (Playwright Chromium 사용. 스크립트가 `LD_LIBRARY_PATH`를 자동 설정)

## 한계와 주의

- 단순 비교용 추정치입니다. **연 2,000만원 초과 금융소득종합과세**, ISA 납입한도(연 2,000만원·총 1억원) 초과, 연금저축·IRP 중도 인출 제한, 해외·선물 ETF, 금은방 시세·부가세, 골드뱅킹 실물 인출 부가세(10%)는 반영하지 않았습니다.
- KRX 금현물·ETF·골드뱅킹의 세금은 2026년 세법 기준이며, 세법·증권사 수수료·총보수가 바뀌면 `config.js` 수정 후 `test_widget.py`를 다시 실행하세요.
- 투자 권유가 아닙니다.

## 📌 투자탐험가 실측 DB·해설

- [KRX 금현물 계좌, 부가세 0원 조건](https://invest-join.tistory.com/entry/krx-gold-spot-1g-account)
