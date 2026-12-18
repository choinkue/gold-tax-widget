/*
 * 「KRX 금현물 vs 금 ETF vs 골드뱅킹 세후 수익 비교 계산기」 위젯 스크립트
 * - 외부 API·라이브러리 의존 없음. 모든 계산은 클라이언트에서 즉시(0ms) 수행.
 * - 계산 핵심(calcAll)은 Node/브라우저 어디서든 쓸 수 있게 UMD로 내보냅니다.
 * - 설정은 config.js(window.GOLD_TAX_CONFIG)에서 읽습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoldTaxWidget = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* config.js를 못 읽었을 때 쓰는 안전한 기본값 (config.js와 같은 값 유지) */
  var FALLBACK_ASSUMPTIONS = {
    goldPricePer100g: 16009000,
    krxFeeRoundTripPct: 0.30,
    krxCustodyAnnualPct: 0.08,
    krxWithdrawVatPct: 10,
    krxWithdrawFeePer100g: 110000,
    etfTerPct: 0.17,
    etfTaxPct: 15.4,
    isaMinYears: 3,
    isaExemptAmount: 2000000,
    isaExcessTaxPct: 9.9,
    pensionPayoutTaxPct: 3.3,
    goldBankSpreadPct: 1.0,
    goldBankTaxPct: 15.4
  };

  var FALLBACK_DEFAULTS = {
    amountManwon: 1000,
    returnPct: 20,
    years: 3,
    etfAccount: 'general',
    withdraw: false
  };

  var FALLBACK_CTA = {
    enabled: true,
    eyebrow: '다음 단계',
    title: '내 조건에 맞는 증권사 KRX 금현물 계좌·수수료 비교 보기',
    description: '',
    buttonText: '증권사 수수료 비교 보기',
    url: '',
    openInNewTab: true,
    sponsored: false,
    sponsorNote: ''
  };

  /* ---------- 유틸 ---------- */

  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function clampNum(v, fallback, min, max) {
    var n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
    if (!isFinite(n)) n = fallback;
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
  }

  function merge(base, extra) {
    var out = {}, k;
    for (k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    }
    if (extra && typeof extra === 'object') {
      for (k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k) && isNum(extra[k])) out[k] = extra[k];
      }
    }
    return out;
  }

  /* ---------- 계산 핵심 ---------- */

  /**
   * @param {Object} input  { amountManwon, returnPct, years, etfAccount, withdraw }
   *   - amountManwon: 투자금액(만원)
   *   - returnPct: 보유기간 총 예상 수익률(%). 세금·수수료 차감 전 금값 상승률
   *   - years: 보유기간(년)
   *   - etfAccount: 'general' | 'isa' | 'pension'
   *   - withdraw: 실물 인출 비교 여부(true면 KRX 금현물에 부가세 10% + 인출 수수료 반영)
   * @param {Object} assumptions config.js의 assumptions
   */
  function calcAll(input, assumptions) {
    var A = merge(FALLBACK_ASSUMPTIONS, assumptions);
    input = input || {};

    var amountManwon = clampNum(input.amountManwon, FALLBACK_DEFAULTS.amountManwon, 0, 1000000000);
    var P = amountManwon * 10000; // 투자원금(원)
    var returnPct = clampNum(input.returnPct, FALLBACK_DEFAULTS.returnPct, -99.9, 100000);
    var years = clampNum(input.years, FALLBACK_DEFAULTS.years, 0, 100);
    var etfAccount = input.etfAccount || 'general';
    if (etfAccount !== 'general' && etfAccount !== 'isa' && etfAccount !== 'pension') etfAccount = 'general';
    var withdraw = !!input.withdraw;

    // 세전 평가금액: 같은 금값 상승률을 3가지 상품에 똑같이 적용
    var V = P * (1 + returnPct / 100);

    /* 1) KRX 금현물 계좌 — 매매차익 비과세 + 실물 인출 때만 부가세 10% */
    var krxTradeFee = P * A.krxFeeRoundTripPct / 100;          // 매매수수료 왕복
    var krxCustodyFee = P * A.krxCustodyAnnualPct / 100 * years; // 보관수수료(연)
    var krxVat = withdraw ? P * A.krxWithdrawVatPct / 100 : 0;   // 부가세 = 평균매입금액 × 10%
    var withdrawUnits = A.goldPricePer100g > 0 ? Math.floor(P / A.goldPricePer100g + 1e-9) : 0;
    var krxWithdrawFee = withdraw ? withdrawUnits * A.krxWithdrawFeePer100g : 0;
    var krxIncomeTax = 0; // 양도·배당소득세 0원(비과세), 금융소득종합과세 제외
    var krxTaxTotal = krxIncomeTax + krxVat;
    var krxFeeTotal = krxTradeFee + krxCustodyFee + krxWithdrawFee;

    /* 2) 국내 상장 금현물·선물 ETF — 일반 15.4% / ISA / 연금저축·IRP */
    var etfTer = P * A.etfTerPct / 100 * years;                  // 총보수(연)
    var etfGain = Math.max(0, (V - etfTer) - P);                 // 과세대상 매매차익
    var etfTax = 0;
    var etfTaxMode = 'general';
    if (etfAccount === 'pension') {
      etfTaxMode = 'pension';
      etfTax = 0; // 과세이연
    } else if (etfAccount === 'isa' && years >= A.isaMinYears) {
      etfTaxMode = 'isa';
      etfTax = Math.max(0, etfGain - A.isaExemptAmount) * A.isaExcessTaxPct / 100;
    } else if (etfAccount === 'isa') {
      etfTaxMode = 'isa_lapsed'; // 의무기간(3년) 미만 → 일반과세
      etfTax = etfGain * A.etfTaxPct / 100;
    } else {
      etfTaxMode = 'general';
      etfTax = etfGain * A.etfTaxPct / 100;
    }
    var etfPensionTaxNote = etfTaxMode === 'pension' ? etfGain * A.pensionPayoutTaxPct / 100 : 0;
    var etfFeeTotal = etfTer;

    /* 3) 은행 골드뱅킹(금통장) — 스프레드 ~1% + 매매차익 15.4% */
    var bankSpread = P * A.goldBankSpreadPct / 100;
    var bankGain = Math.max(0, (V - bankSpread) - P);
    var bankTax = bankGain * A.goldBankTaxPct / 100;
    var bankFeeTotal = bankSpread;

    /* 원 단위 반올림 — 화면에서 '평가금액 − 세금 − 비용 = 실수령액'이 정확히 맞도록 */
    var Vr = Math.round(V);
    var krxTaxR = Math.round(krxTaxTotal);
    var krxFeeR = Math.round(krxFeeTotal);
    var krxNet = Vr - krxTaxR - krxFeeR;

    var etfTaxR = Math.round(etfTax);
    var etfFeeR = Math.round(etfFeeTotal);
    var etfNet = Vr - etfTaxR - etfFeeR;

    var bankTaxR = Math.round(bankTax);
    var bankFeeR = Math.round(bankFeeTotal);
    var bankNet = Vr - bankTaxR - bankFeeR;

    var products = {
      krx: {
        id: 'krx',
        name: 'KRX 금현물 계좌',
        shortName: 'KRX 금현물',
        net: krxNet,
        gainNet: krxNet - Math.round(P),
        tax: krxTaxR,
        fees: krxFeeR,
        incomeTax: 0,
        vat: Math.round(krxVat),
        tradeFee: Math.round(krxTradeFee),
        custodyFee: Math.round(krxCustodyFee),
        withdrawFee: Math.round(krxWithdrawFee),
        withdrawUnits: withdrawUnits,
        canWithdraw: withdrawUnits > 0
      },
      etf: {
        id: 'etf',
        name: '금 ETF',
        shortName: '금 ETF',
        net: etfNet,
        gainNet: etfNet - Math.round(P),
        tax: etfTaxR,
        fees: etfFeeR,
        ter: Math.round(etfTer),
        account: etfAccount,
        taxMode: etfTaxMode,
        taxableGain: Math.round(etfGain),
        pensionTaxNote: Math.round(etfPensionTaxNote)
      },
      bank: {
        id: 'bank',
        name: '은행 골드뱅킹',
        shortName: '골드뱅킹',
        net: bankNet,
        gainNet: bankNet - Math.round(P),
        tax: bankTaxR,
        fees: bankFeeR,
        spread: Math.round(bankSpread)
      }
    };

    var order = ['krx', 'etf', 'bank'];
    var ranking = order.slice().sort(function (a, b) {
      var diff = products[b].net - products[a].net;
      if (diff !== 0) return diff;
      return order.indexOf(a) - order.indexOf(b);
    });
    var bestId = ranking[0];
    var worstId = ranking[ranking.length - 1];

    // 세금 차이(최대 − 최소)
    var taxMaxId = order[0], taxMinId = order[0];
    for (var i = 1; i < order.length; i++) {
      if (products[order[i]].tax > products[taxMaxId].tax) taxMaxId = order[i];
      if (products[order[i]].tax < products[taxMinId].tax) taxMinId = order[i];
    }
    var taxDiff = products[taxMaxId].tax - products[taxMinId].tax;

    return {
      input: {
        amountManwon: amountManwon,
        amountWon: P,
        returnPct: returnPct,
        years: years,
        etfAccount: etfAccount,
        withdraw: withdraw
      },
      evaluatedValue: Vr,
      products: products,
      ranking: ranking,
      bestId: bestId,
      worstId: worstId,
      netDiff: products[bestId].net - products[worstId].net,
      taxDiff: taxDiff,
      taxMaxId: taxMaxId,
      taxMinId: taxMinId,
      assumptions: A
    };
  }

  /* ---------- 화면 렌더링 ---------- */

  var IDS = ['krx', 'etf', 'bank'];

  function fmtWon(v) {
    return Math.round(v).toLocaleString('ko-KR') + '원';
  }

  function fmtSignedWon(v) {
    var n = Math.round(v);
    var sign = n > 0 ? '+' : (n < 0 ? '-' : '');
    return sign + Math.abs(n).toLocaleString('ko-KR') + '원';
  }

  function fmtNum(v) {
    var n = Math.round(v * 100) / 100;
    return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function getConfig() {
    var cfg = (typeof window !== 'undefined' && window.GOLD_TAX_CONFIG) ? window.GOLD_TAX_CONFIG : {};
    return {
      version: cfg.version || '2026-12-19',
      asOf: cfg.asOf || '2026년 세법 기준',
      defaults: merge(FALLBACK_DEFAULTS, cfg.defaults),
      assumptions: merge(FALLBACK_ASSUMPTIONS, cfg.assumptions),
      cta: (function () {
        var c = cfg.cta || {};
        var out = {};
        for (var k in FALLBACK_CTA) {
          if (Object.prototype.hasOwnProperty.call(FALLBACK_CTA, k)) {
            out[k] = (c[k] !== undefined) ? c[k] : FALLBACK_CTA[k];
          }
        }
        return out;
      })()
    };
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setTax(id, amountText, tagText) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = amountText;
    if (tagText) {
      var em = document.createElement('em');
      em.textContent = tagText;
      el.appendChild(em);
    }
  }

  function renderSummary(res) {
    var best = res.products[res.bestId];
    var worst = res.products[res.worstId];
    var taxMax = res.products[res.taxMaxId];
    var taxMin = res.products[res.taxMinId];

    setText('gtw-best-name', best.shortName);
    setText('gtw-best-net', fmtWon(best.net) + ' · 수익 ' + fmtSignedWon(best.gainNet));

    setText('gtw-taxdiff-value', fmtWon(res.taxDiff));
    setText('gtw-taxdiff-sub', taxMax.shortName + ' ' + fmtWon(taxMax.tax) + ' · ' + taxMin.shortName + ' ' + fmtWon(taxMin.tax));

    setText('gtw-netdiff-value', fmtWon(res.netDiff));
    setText('gtw-netdiff-sub', best.shortName + ' − ' + worst.shortName);
  }

  function renderCards(res) {
    var inp = res.input;
    var A = res.assumptions;
    var p = res.products;
    var bestNet = p[res.bestId].net;

    // 막대는 '세후 수익금(세후 실수령액 − 투자원금)' 기준 — 실수령액은 몇 % 차이라 막대로는 티가 안 나기 때문
    var maxGain = 0;
    for (var i = 0; i < IDS.length; i++) {
      var g = p[IDS[i]].gainNet;
      if (g > maxGain) maxGain = g;
    }

    for (var j = 0; j < IDS.length; j++) {
      var id = IDS[j];
      var item = p[id];
      var card = document.getElementById('gtw-card-' + id);
      var rankEl = document.getElementById('gtw-rank-' + id);
      var barEl = document.getElementById('gtw-bar-' + id);

      var isBest = (id === res.bestId);
      if (card) card.classList.toggle('is-best', isBest);

      if (rankEl) {
        rankEl.className = 'gtw-rank' + (isBest ? ' best' : '');
        if (isBest) {
          rankEl.textContent = '세후 1위';
        } else {
          rankEl.textContent = '1위 대비 -' + Math.abs(bestNet - item.net).toLocaleString('ko-KR') + '원';
        }
      }

      setText('gtw-net-' + id, fmtWon(item.net));

      var barLabel;
      if (item.gainNet >= 0) {
        barLabel = '세후 수익금 ' + fmtSignedWon(item.gainNet);
      } else {
        barLabel = '세후 손익 ' + fmtSignedWon(item.gainNet);
      }
      setText('gtw-barlabel-' + id, barLabel);

      var pct = 0;
      if (maxGain > 0 && item.gainNet > 0) {
        pct = Math.max(4, Math.round(item.gainNet / maxGain * 1000) / 10);
      }
      if (barEl) barEl.style.width = pct + '%';
    }

    /* KRX 금현물 */
    var krx = p.krx;
    if (inp.withdraw) {
      setTax('gtw-tax-krx', fmtWon(krx.tax), '부가세 ' + fmtNum(A.krxWithdrawVatPct) + '%');
    } else {
      setTax('gtw-tax-krx', '0원', '비과세');
    }
    setText('gtw-fees-krx', fmtWon(krx.fees));

    var krxDetail;
    if (inp.withdraw) {
      var vatTxt = '실물 인출: 부가세 ' + fmtNum(A.krxWithdrawVatPct) + '% ' + fmtWon(krx.vat) +
        '(평균매입금액 기준) + 인출 수수료 ' + fmtWon(krx.withdrawFee);
      if (krx.canWithdraw) {
        vatTxt += '(100g×' + krx.withdrawUnits + '개)';
      } else {
        vatTxt += '(투자금이 100g=' + fmtWon(A.goldPricePer100g) + ' 미만이면 실물 인출 불가로 수수료 0원)';
      }
      krxDetail = vatTxt + '. 인출하지 않으면 세금 0원(비과세). 매매 ' + fmtWon(krx.tradeFee) +
        ' + 보관 ' + fmtWon(krx.custodyFee) + '.';
    } else {
      krxDetail = '차익 비과세(양도·배당소득세 0원) · 금융소득종합과세 제외 · 장내 거래 부가세 면제. 매매 왕복 ' +
        fmtNum(A.krxFeeRoundTripPct) + '%(' + fmtWon(krx.tradeFee) + ') + 보관 연 ' +
        fmtNum(A.krxCustodyAnnualPct) + '%×' + fmtNum(inp.years) + '년(' + fmtWon(krx.custodyFee) + ').';
    }
    setText('gtw-detail-krx', krxDetail);

    /* 금 ETF */
    var etf = p.etf;
    if (etf.taxMode === 'pension') {
      setTax('gtw-tax-etf', '0원', '과세이연');
    } else if (etf.taxMode === 'isa') {
      setTax('gtw-tax-etf', fmtWon(etf.tax), etf.tax > 0 ? '초과분 ' + fmtNum(A.isaExcessTaxPct) + '%' : '비과세 한도');
    } else if (etf.taxMode === 'isa_lapsed') {
      setTax('gtw-tax-etf', fmtWon(etf.tax), '일반과세 ' + fmtNum(A.etfTaxPct) + '%');
    } else {
      setTax('gtw-tax-etf', fmtWon(etf.tax), fmtNum(A.etfTaxPct) + '%');
    }
    setText('gtw-fees-etf', fmtWon(etf.fees));

    var etfDetail;
    if (etf.taxMode === 'pension') {
      etfDetail = '연금저축·IRP: 과세이연 0원 · 수령 시 연금소득세 3.3~5.5%(' +
        fmtNum(A.pensionPayoutTaxPct) + '% 가정 시 ' + fmtWon(etf.pensionTaxNote) +
        ') · 중도해지 시 16.5% · 실물 인출 불가. 총보수 연 ' + fmtNum(A.etfTerPct) + '%×' + fmtNum(inp.years) + '년.';
    } else if (etf.taxMode === 'isa') {
      etfDetail = 'ISA 일반형: 비과세 ' + fmtWon(A.isaExemptAmount) + ', 초과분 ' +
        fmtNum(A.isaExcessTaxPct) + '% 분리과세(의무기간 ' + fmtNum(A.isaMinYears) +
        '년 충족) · 서민형은 400만원 · 실물 인출 불가. 총보수 연 ' + fmtNum(A.etfTerPct) + '%×' + fmtNum(inp.years) + '년.';
    } else if (etf.taxMode === 'isa_lapsed') {
      etfDetail = 'ISA 의무기간(' + fmtNum(A.isaMinYears) + '년) 미만이라 비과세 혜택 없이 일반과세 ' +
        fmtNum(A.etfTaxPct) + '% 적용 · 실물 인출 불가. 총보수 연 ' + fmtNum(A.etfTerPct) + '%×' + fmtNum(inp.years) + '년.';
    } else {
      etfDetail = '일반 계좌 매매차익 배당소득세 ' + fmtNum(A.etfTaxPct) +
        '%(지방세 포함) · 실물 인출 불가 · 총보수 연 ' + fmtNum(A.etfTerPct) + '%×' + fmtNum(inp.years) + '년.';
    }
    setText('gtw-detail-etf', etfDetail);

    /* 은행 골드뱅킹 */
    var bank = p.bank;
    setTax('gtw-tax-bank', fmtWon(bank.tax), fmtNum(A.goldBankTaxPct) + '%');
    setText('gtw-fees-bank', fmtWon(bank.fees));
    setText('gtw-detail-bank',
      '매매차익 배당소득세 ' + fmtNum(A.goldBankTaxPct) + '% + 매매기준율×' + fmtNum(A.goldBankSpreadPct) +
      '% 스프레드 ' + fmtWon(bank.spread) + ' · 금융소득종합과세 대상 · 실물 인출 시 부가세 10% 별도(미반영).');
  }

  function renderNotes(cfg) {
    var A = cfg.assumptions;
    var el = document.getElementById('gtw-notes');
    if (!el) return;
    el.innerHTML =
      '<p><b>KRX 금현물</b> 양도·배당소득 비과세, 금융소득종합과세 제외. 실물 인출 때만 평균매입금액의 ' +
      fmtNum(A.krxWithdrawVatPct) + '% 부가세 + 100g 단위 출고·운송 수수료.</p>' +
      '<p><b>금 ETF</b> 일반 계좌 ' + fmtNum(A.etfTaxPct) + '%, ISA 일반형 ' + fmtNum(A.isaExemptAmount / 10000) +
      '만원 비과세·초과분 ' + fmtNum(A.isaExcessTaxPct) + '%, 연금저축·IRP는 과세이연(수령 시 3.3~5.5%). 실물 인출 불가.</p>' +
      '<p><b>골드뱅킹</b> 매매기준율×' + fmtNum(A.goldBankSpreadPct) + '% 스프레드 + 매매차익 ' + fmtNum(A.goldBankTaxPct) + '%.</p>' +
      '<p><b>가정</b> 예상 수익률은 세금·수수료 차감 전 금값 상승률(보유기간 누적). KRX 매매수수료 왕복 ' +
      fmtNum(A.krxFeeRoundTripPct) + '%·보관 연 ' + fmtNum(A.krxCustodyAnnualPct) + '%, ETF 총보수 연 ' +
      fmtNum(A.etfTerPct) + '%, 골드뱅킹 스프레드 ' + fmtNum(A.goldBankSpreadPct) + '%. ' + cfg.asOf +
      ' · 단순 비교용 추정치이며 연 2,000만원 초과 금융소득 종합과세·금은방 시세는 반영하지 않았습니다. 투자 권유가 아닙니다.</p>';
  }

  function renderCta(cfg) {
    var box = document.getElementById('gtw-cta');
    if (!box) return;
    var c = cfg.cta;
    if (c.enabled === false) {
      box.hidden = true;
      return;
    }
    box.hidden = false;

    setText('gtw-cta-eyebrow', c.eyebrow || '');
    setText('gtw-cta-title-text', c.title || '');
    setText('gtw-cta-desc', c.description || '');

    var btn = document.getElementById('gtw-cta-btn');
    if (btn) {
      var url = String(c.url || '').trim();
      btn.textContent = c.buttonText || '보기';
      if (url && url !== '#') {
        btn.href = url;
        if (c.openInNewTab !== false) btn.target = '_blank'; else btn.removeAttribute('target');
        btn.rel = 'noopener noreferrer' + (c.sponsored ? ' sponsored' : '');
        btn.classList.remove('is-disabled');
        btn.removeAttribute('aria-disabled');
      } else {
        btn.removeAttribute('href');
        btn.removeAttribute('target');
        btn.setAttribute('aria-disabled', 'true');
        btn.classList.add('is-disabled');
      }
    }

    var sp = document.getElementById('gtw-cta-sponsored');
    if (sp) sp.hidden = !c.sponsored;

    var note = document.getElementById('gtw-cta-note');
    if (note) {
      if (c.sponsored && c.sponsorNote) {
        note.hidden = false;
        note.textContent = c.sponsorNote;
      } else {
        note.hidden = true;
        note.textContent = '';
      }
    }
  }

  /* ---------- iframe 높이 자동 조절(postMessage) ---------- */

  function postHeight() {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
    try {
      var h = Math.ceil(document.documentElement.scrollHeight);
      if (document.body && document.body.scrollHeight > h) h = Math.ceil(document.body.scrollHeight);
      window.parent.postMessage({ type: 'gold-tax-widget:height', height: h }, '*');
    } catch (e) { /* ignore */ }
  }

  /* ---------- DOM 초기화 ---------- */

  var state = { cfg: null, lastResult: null, bound: false };

  function readInputs() {
    var amountEl = document.getElementById('gtw-amount');
    var returnEl = document.getElementById('gtw-return');
    var yearsEl = document.getElementById('gtw-years');
    var withdrawEl = document.getElementById('gtw-withdraw');
    var checked = document.querySelector('input[name="gtw-etf-account"]:checked');

    return {
      amountManwon: amountEl ? amountEl.value : 0,
      returnPct: returnEl ? returnEl.value : 0,
      years: yearsEl ? yearsEl.value : 0,
      etfAccount: checked ? checked.value : 'general',
      withdraw: !!(withdrawEl && withdrawEl.checked)
    };
  }

  function render() {
    // 매 렌더마다 config.js 값을 다시 읽어, 런타임 설정 변경(CTA 교체 등)도 바로 반영
    state.cfg = getConfig();
    var res = calcAll(readInputs(), state.cfg.assumptions);
    state.lastResult = res;
    renderSummary(res);
    renderCards(res);
    renderNotes(state.cfg);
    renderCta(state.cfg);
    // postMessage는 렌더 직후
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(postHeight);
    else postHeight();
    return res;
  }

  function applyDefaults() {
    var d = state.cfg.defaults;
    var amountEl = document.getElementById('gtw-amount');
    var returnEl = document.getElementById('gtw-return');
    var yearsEl = document.getElementById('gtw-years');
    var withdrawEl = document.getElementById('gtw-withdraw');
    if (amountEl) amountEl.value = d.amountManwon;
    if (returnEl) returnEl.value = d.returnPct;
    if (yearsEl) yearsEl.value = d.years;
    if (withdrawEl) withdrawEl.checked = !!d.withdraw;
    var radios = document.querySelectorAll('input[name="gtw-etf-account"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = (radios[i].value === (d.etfAccount || 'general'));
    }
  }

  function bind() {
    if (state.bound) return;
    state.bound = true;

    var ids = ['gtw-amount', 'gtw-return', 'gtw-years'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) {
        el.addEventListener('input', render);
        el.addEventListener('change', render);
      }
    }
    var withdrawEl = document.getElementById('gtw-withdraw');
    if (withdrawEl) {
      withdrawEl.addEventListener('change', render);
      withdrawEl.addEventListener('input', render);
    }
    var radios = document.querySelectorAll('input[name="gtw-etf-account"]');
    for (var j = 0; j < radios.length; j++) {
      radios[j].addEventListener('change', render);
      radios[j].addEventListener('input', render);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', postHeight);
      window.addEventListener('load', postHeight);
    }
    if (typeof ResizeObserver === 'function') {
      try {
        var root = document.getElementById('gtw-root') || document.body;
        var ro = new ResizeObserver(function () { postHeight(); });
        ro.observe(root);
      } catch (e) { /* ignore */ }
    }
  }

  function init() {
    if (typeof document === 'undefined') return null;
    state.cfg = getConfig();
    if (!document.getElementById('gtw-root')) return null;
    applyDefaults();
    bind();
    return render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  return {
    calcAll: calcAll,
    init: init,
    render: render,
    getLastResult: function () { return state.lastResult; },
    FALLBACK_ASSUMPTIONS: FALLBACK_ASSUMPTIONS,
    FALLBACK_DEFAULTS: FALLBACK_DEFAULTS
  };
});
