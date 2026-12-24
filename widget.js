/*
 * 「금 투자 세후 수익 비교」 위젯 스크립트 — 4060 초심플 UI (2026-12-21 개편)
 * - 외부 API·라이브러리 의존 없음. 모든 계산은 클라이언트에서 즉시 수행.
 * - 계산 핵심(calcAll)은 원래 로직 그대로 유지하고 화면만 쉽고 크게 바꿨습니다.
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
    title: 'KRX 금현물 1g 계좌, 증권사 수수료 비교',
    description: '미래에셋 0.165% · 하나 0.22% · 키움 0.33%를 비교했어요.',
    url: 'https://invest-join.tistory.com/entry/krx-gold-spot-1g-account',
    openInNewTab: true
  };

  var POST_MESSAGE_TYPE = 'gold-tax-widget:height';

  /* ---------- postMessage 허용 origin ---------- */
  var ALLOWED_ORIGINS = ['https://choinkue.github.io', 'https://invest-join.tistory.com'];

  function ownOrigin() {
    if (typeof window === 'undefined' || !window.location) return '';
    var o = String(window.location.origin || '');
    return /^https?:\/\//.test(o) ? o : '';
  }

  // 로컬·동일 출처 테스트 허용
  if (ownOrigin() && ALLOWED_ORIGINS.indexOf(ownOrigin()) === -1) ALLOWED_ORIGINS.push(ownOrigin());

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

  /* ---------- 계산 핵심 (원래 로직 그대로) ---------- */

  function calcAll(input, assumptions) {
    var A = merge(FALLBACK_ASSUMPTIONS, assumptions);
    input = input || {};

    var amountManwon = clampNum(input.amountManwon, FALLBACK_DEFAULTS.amountManwon, 0, 1000000000);
    var P = amountManwon * 10000;
    var returnPct = clampNum(input.returnPct, FALLBACK_DEFAULTS.returnPct, -99.9, 100000);
    var years = clampNum(input.years, FALLBACK_DEFAULTS.years, 0, 100);
    var etfAccount = input.etfAccount || 'general';
    if (etfAccount !== 'general' && etfAccount !== 'isa' && etfAccount !== 'pension') etfAccount = 'general';
    var withdraw = !!input.withdraw;

    var V = P * (1 + returnPct / 100);

    /* 1) KRX 금현물 계좌 */
    var krxTradeFee = P * A.krxFeeRoundTripPct / 100;
    var krxCustodyFee = P * A.krxCustodyAnnualPct / 100 * years;
    var krxVat = withdraw ? P * A.krxWithdrawVatPct / 100 : 0;
    var withdrawUnits = A.goldPricePer100g > 0 ? Math.floor(P / A.goldPricePer100g + 1e-9) : 0;
    var krxWithdrawFee = withdraw ? withdrawUnits * A.krxWithdrawFeePer100g : 0;
    var krxIncomeTax = 0;
    var krxTaxTotal = krxIncomeTax + krxVat;
    var krxFeeTotal = krxTradeFee + krxCustodyFee + krxWithdrawFee;

    /* 2) 금 ETF (일반 계좌 기준) */
    var etfTer = P * A.etfTerPct / 100 * years;
    var etfGain = Math.max(0, (V - etfTer) - P);
    var etfTax = 0;
    var etfTaxMode = 'general';
    if (etfAccount === 'pension') {
      etfTaxMode = 'pension';
      etfTax = 0;
    } else if (etfAccount === 'isa' && years >= A.isaMinYears) {
      etfTaxMode = 'isa';
      etfTax = Math.max(0, etfGain - A.isaExemptAmount) * A.isaExcessTaxPct / 100;
    } else if (etfAccount === 'isa') {
      etfTaxMode = 'isa_lapsed';
      etfTax = etfGain * A.etfTaxPct / 100;
    } else {
      etfTaxMode = 'general';
      etfTax = etfGain * A.etfTaxPct / 100;
    }
    var etfPensionTaxNote = etfTaxMode === 'pension' ? etfGain * A.pensionPayoutTaxPct / 100 : 0;
    var etfFeeTotal = etfTer;

    /* 3) 은행 골드뱅킹 */
    var bankSpread = P * A.goldBankSpreadPct / 100;
    var bankGain = Math.max(0, (V - bankSpread) - P);
    var bankTax = bankGain * A.goldBankTaxPct / 100;
    var bankFeeTotal = bankSpread;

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
        id: 'krx', name: 'KRX 금현물 계좌', shortName: 'KRX 금현물',
        net: krxNet, gainNet: krxNet - Math.round(P), tax: krxTaxR, fees: krxFeeR,
        incomeTax: 0, vat: Math.round(krxVat), tradeFee: Math.round(krxTradeFee),
        custodyFee: Math.round(krxCustodyFee), withdrawFee: Math.round(krxWithdrawFee),
        withdrawUnits: withdrawUnits, canWithdraw: withdrawUnits > 0
      },
      etf: {
        id: 'etf', name: '금 ETF', shortName: '금 ETF',
        net: etfNet, gainNet: etfNet - Math.round(P), tax: etfTaxR, fees: etfFeeR,
        ter: Math.round(etfTer), account: etfAccount, taxMode: etfTaxMode,
        taxableGain: Math.round(etfGain), pensionTaxNote: Math.round(etfPensionTaxNote)
      },
      bank: {
        id: 'bank', name: '은행 골드뱅킹', shortName: '골드뱅킹',
        net: bankNet, gainNet: bankNet - Math.round(P), tax: bankTaxR, fees: bankFeeR,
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

    var taxMaxId = order[0], taxMinId = order[0];
    for (var i = 1; i < order.length; i++) {
      if (products[order[i]].tax > products[taxMaxId].tax) taxMaxId = order[i];
      if (products[order[i]].tax < products[taxMinId].tax) taxMinId = order[i];
    }
    var taxDiff = products[taxMaxId].tax - products[taxMinId].tax;

    return {
      input: {
        amountManwon: amountManwon, amountWon: P, returnPct: returnPct,
        years: years, etfAccount: etfAccount, withdraw: withdraw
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

  /* ---------- 표시 도구 ---------- */

  function fmtWon(v) {
    return Math.round(v).toLocaleString('ko-KR') + '원';
  }

  function getConfig() {
    var cfg = (typeof window !== 'undefined' && window.GOLD_TAX_CONFIG) ? window.GOLD_TAX_CONFIG : {};
    var c = cfg.cta || {};
    var cta = {};
    for (var k in FALLBACK_CTA) {
      if (Object.prototype.hasOwnProperty.call(FALLBACK_CTA, k)) {
        cta[k] = (c[k] !== undefined) ? c[k] : FALLBACK_CTA[k];
      }
    }
    var d = cfg.defaults || {};
    return {
      version: cfg.version || '2026-12-19',
      defaults: {
        amountManwon: isNum(Number(d.amountManwon)) ? Number(d.amountManwon) : FALLBACK_DEFAULTS.amountManwon,
        returnPct: isNum(Number(d.returnPct)) ? Number(d.returnPct) : FALLBACK_DEFAULTS.returnPct,
        years: isNum(Number(d.years)) ? Number(d.years) : FALLBACK_DEFAULTS.years
      },
      assumptions: merge(FALLBACK_ASSUMPTIONS, cfg.assumptions),
      cta: cta
    };
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  /* ---------- 저장·복사 도우미 (이 브라우저에만 저장) ---------- */

  var SAVE_KEY = 'calc-hub:v1:gold-tax';
  var EXAMPLES = {
    'gold-1000': { amountManwon: 1000, returnPct: 20, years: 3 },
    'gold-500-1y': { amountManwon: 500, returnPct: 10, years: 1 },
    'gold-3000-5y': { amountManwon: 3000, returnPct: 30, years: 5 }
  };

  function saveState() {
    try {
      var a = document.getElementById('gtw-amount');
      var r = document.getElementById('gtw-return');
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        amountManwon: Number(a && a.value) || 0,
        returnPct: Number(r && r.value) || 0,
        years: state.years
      }));
    } catch (e) { /* 저장을 못 하는 브라우저에서는 넘어갑니다 */ }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearState() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function buildSummary(res) {
    var p = res.products;
    var best = p[res.bestId];
    return [
      '금 투자 ' + res.input.amountManwon.toLocaleString('ko-KR') + '만원 · 수익률 ' + res.input.returnPct + '% · ' + res.input.years + '년',
      '세후 실수령: KRX 금현물 ' + fmtWon(p.krx.net) + ' / 금 ETF ' + fmtWon(p.etf.net) + ' / 골드뱅킹 ' + fmtWon(p.bank.net),
      '가장 유리: ' + best.shortName + ' (' + fmtWon(best.net) + ') · 참고용 계산기 허브'
    ].join('\n');
  }

  /* ---------- 화면 렌더링 ---------- */

  function paint(res) {
    var best = res.products[res.bestId];
    var second = res.products[res.ranking[1]];
    var inp = res.input;

    var labelEl = document.getElementById('gtw-hero-label');
    if (labelEl) {
      labelEl.innerHTML = '가장 많이 남는 방법 · <em>' + best.shortName + '</em>';
    }
    setText('gtw-best-net', fmtWon(res.bestNet !== undefined ? res.bestNet : best.net));

    var lineEl = document.getElementById('gtw-line');
    if (lineEl) {
      if (inp.amountWon <= 0) {
        lineEl.textContent = '투자금을 넣으면 3가지 방법을 바로 비교해 드려요.';
      } else {
        lineEl.textContent = '세전 ' + fmtWon(res.evaluatedValue) + ' → 세금·수수료 빼고 ' + fmtWon(best.net) + '이에요.';
      }
    }

    /* 순위 목록 — 많은 순서대로 + 비율 막대 */
    var maxNet = 0;
    for (var k = 0; k < res.ranking.length; k++) {
      maxNet = Math.max(maxNet, res.products[res.ranking[k]].net);
    }
    var rankEl = document.getElementById('gtw-rank');
    if (rankEl) {
      rankEl.innerHTML = '';
      for (var i = 0; i < res.ranking.length; i++) {
        var id = res.ranking[i];
        var p = res.products[id];
        var row = document.createElement('div');
        row.className = 'w-rank-row' + (id === res.bestId ? ' is-best' : '');
        row.setAttribute('data-id', id);

        var name = document.createElement('span');
        name.className = 'w-rank-name';
        name.textContent = p.shortName;
        if (id === res.bestId) {
          var badge = document.createElement('em');
          badge.textContent = (inp.amountWon > 0) ? '1등' : '기본';
          name.appendChild(badge);
        }

        var val = document.createElement('span');
        val.className = 'w-rank-val';
        val.textContent = fmtWon(p.net);

        var bar = document.createElement('div');
        bar.className = 'w-rank-bar';
        var fill = document.createElement('i');
        fill.style.width = (maxNet > 0 ? Math.max(2, (p.net / maxNet) * 100) : 0).toFixed(1) + '%';
        bar.appendChild(fill);

        var sub = document.createElement('span');
        sub.className = 'w-rank-sub';
        sub.textContent = '세금 ' + fmtWon(p.tax) + ' · 수수료 ' + fmtWon(p.fees);

        row.appendChild(name);
        row.appendChild(val);
        row.appendChild(bar);
        row.appendChild(sub);
        rankEl.appendChild(row);
      }
    }

    var msgEl = document.getElementById('gtw-msg');
    if (msgEl) {
      var txt;
      if (inp.amountWon <= 0) {
        txt = '투자금을 넣고 3가지 방법을 비교해 보세요. 1,000만원·20%·3년이면 바로 결과가 나와요.';
      } else if (res.netDiff <= 0) {
        txt = '세 가지 방법의 남는 돈이 똑같아요. 수수료가 적은 계좌를 고르면 돼요.';
      } else {
        txt = best.shortName + '이 2등 ' + second.shortName + '보다 ' + fmtWon(best.net - second.net) + ' 더 남아요.';
        if (best.id === 'krx') txt += ' 금현물은 세금 0원이라 3년 이상 묵둘 돈이면 유리해요.';
        else if (best.id === 'etf') txt += ' ISA·연금계좌로 담으면 세금을 더 줄일 수 있어요.';
        else txt += ' 수수료와 세금이 모두 붙으니 다른 방법과 꼭 비교해 보세요.';
      }
      msgEl.textContent = txt;
    }
  }

  function renderCta(cfg) {
    var box = document.getElementById('gtw-cta');
    if (!box) return;
    var c = cfg.cta;
    if (c.enabled === false) { box.hidden = true; return; }
    box.hidden = false;
    setText('gtw-cta-title', c.title || '');
    setText('gtw-cta-desc', c.description || '');
    var url = String(c.url || '').trim();
    if (url && url !== '#') {
      box.href = url;
      if (c.openInNewTab !== false) box.target = '_blank'; else box.removeAttribute('target');
      box.rel = 'noopener noreferrer';
    } else {
      box.hidden = true;
    }
  }

  /* ---------- iframe 높이 자동 조절(postMessage) ---------- */

  function contentHeight() {
    var root = document.getElementById('gtw-root');
    if (root && typeof root.getBoundingClientRect === 'function') {
      return Math.max(1, Math.ceil(root.getBoundingClientRect().bottom + (window.scrollY || 0) + 2));
    }
    var h = Math.ceil(document.documentElement.scrollHeight);
    if (document.body && document.body.scrollHeight > h) h = Math.ceil(document.body.scrollHeight);
    return h;
  }

  // 전송 대상: 허용된 referrer → 허용된 자기 origin → 기본 배포 origin
  function targetOrigin() {
    var ref = '';
    try {
      if (document.referrer) ref = new URL(document.referrer).origin;
    } catch (e) { /* ignore */ }
    if (ALLOWED_ORIGINS.indexOf(ref) !== -1) return ref;
    var own = ownOrigin();
    if (ALLOWED_ORIGINS.indexOf(own) !== -1) return own;
    return 'https://choinkue.github.io';
  }

  function postHeight() {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
    try {
      window.parent.postMessage({ type: POST_MESSAGE_TYPE, height: contentHeight() }, targetOrigin());
    } catch (e) { /* ignore */ }
  }

  /* ---------- DOM 초기화 ---------- */

  var state = { cfg: null, lastResult: null, bound: false, years: 3 };
  var amountSlider = null;

  function numVal(id) {
    var el = document.getElementById(id);
    if (!el) return 0;
    var n = Number(el.value);
    if (!isFinite(n) || n < 0) return 0;
    return n;
  }

  function readInputs() {
    return {
      amountManwon: Math.min(numVal('gtw-amount'), 1000000000),
      returnPct: Math.min(numVal('gtw-return'), 100000),
      years: state.years,
      etfAccount: 'general',
      withdraw: false
    };
  }

  function syncSlider() {
    if (!amountSlider) return;
    var v = numVal('gtw-amount');
    amountSlider.value = String(Math.max(0, Math.min(5000, v)));
  }

  function syncChips() {
    var amountEl = document.getElementById('gtw-amount');
    var returnEl = document.getElementById('gtw-return');
    var amount = amountEl ? String(Number(amountEl.value)) : '';
    var ret = returnEl ? String(Number(returnEl.value)) : '';
    var rchips = document.querySelectorAll('[data-return]');
    for (var i = 0; i < rchips.length; i++) rchips[i].classList.toggle('is-on', rchips[i].getAttribute('data-return') === ret);
    var ychips = document.querySelectorAll('[data-years]');
    for (var j = 0; j < ychips.length; j++) ychips[j].classList.toggle('is-on', String(state.years) === ychips[j].getAttribute('data-years'));
    var echips = document.querySelectorAll('[data-example]');
    for (var e = 0; e < echips.length; e++) {
      var ex = EXAMPLES[echips[e].getAttribute('data-example')];
      var on = !!ex && String(ex.amountManwon) === amount && String(ex.returnPct) === ret && String(ex.years) === String(state.years);
      echips[e].classList.toggle('is-on', on);
      echips[e].setAttribute('aria-pressed', String(on));
    }
  }

  function renderDom() {
    state.cfg = getConfig();
    var res = calcAll(readInputs(), state.cfg.assumptions);
    state.lastResult = res;
    syncSlider();
    syncChips();
    paint(res);
    renderCta(state.cfg);
    saveState();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(postHeight);
    else postHeight();
    return res;
  }

  function applyDefaults() {
    var d = state.cfg.defaults;
    state.years = d.years;
    var amountEl = document.getElementById('gtw-amount');
    var returnEl = document.getElementById('gtw-return');
    if (amountEl) amountEl.value = d.amountManwon;
    if (returnEl) returnEl.value = d.returnPct;
  }

  function applyState(st) {
    if (!st) return;
    var amountEl = document.getElementById('gtw-amount');
    var returnEl = document.getElementById('gtw-return');
    if (amountEl && isFinite(Number(st.amountManwon))) amountEl.value = st.amountManwon;
    if (returnEl && isFinite(Number(st.returnPct))) returnEl.value = st.returnPct;
    if (isFinite(Number(st.years))) state.years = Number(st.years);
  }

  function applyExample(id) {
    var ex = EXAMPLES[id];
    if (!ex) return;
    applyState(ex);
    renderDom();
  }

  function reset() {
    applyDefaults();
    clearState();
    var rb = document.getElementById('gtw-restored');
    if (rb) rb.hidden = true;
    renderDom();
  }

  function setBtnText(btn, text) {
    if (!btn) return;
    if (!btn.getAttribute('data-label')) btn.setAttribute('data-label', btn.textContent);
    btn.textContent = text;
    setTimeout(function () { btn.textContent = btn.getAttribute('data-label'); }, 1800);
  }

  function bind() {
    if (state.bound) return;
    state.bound = true;

    var ids = ['gtw-amount', 'gtw-return'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) {
        el.addEventListener('input', renderDom);
        el.addEventListener('change', renderDom);
      }
    }

    amountSlider = document.getElementById('gtw-amount-slider');
    if (amountSlider) {
      amountSlider.addEventListener('input', function () {
        var el = document.getElementById('gtw-amount');
        if (el) { el.value = amountSlider.value; }
        renderDom();
      });
    }

    var abtns = document.querySelectorAll('[data-add]');
    for (var a = 0; a < abtns.length; a++) {
      abtns[a].addEventListener('click', function () {
        var el = document.getElementById('gtw-amount');
        if (!el) return;
        var cur = Number(el.value);
        if (!isFinite(cur)) cur = 0;
        el.value = String(Math.min(10000000, cur + Number(this.getAttribute('data-add'))));
        renderDom();
      });
    }
    var rbtns = document.querySelectorAll('[data-reset]');
    for (var r = 0; r < rbtns.length; r++) {
      rbtns[r].addEventListener('click', function () {
        var el = document.getElementById('gtw-amount');
        if (el) el.value = '0';
        renderDom();
      });
    }
    var retChips = document.querySelectorAll('[data-return]');
    for (var c = 0; c < retChips.length; c++) {
      retChips[c].addEventListener('click', function () {
        var el = document.getElementById('gtw-return');
        if (el) el.value = this.getAttribute('data-return');
        renderDom();
      });
    }
    var ychips = document.querySelectorAll('[data-years]');
    for (var y = 0; y < ychips.length; y++) {
      ychips[y].addEventListener('click', function () {
        var n = Number(this.getAttribute('data-years'));
        state.years = isFinite(n) && n >= 0 ? n : 3;
        renderDom();
      });
    }
    var echips = document.querySelectorAll('[data-example]');
    for (var e = 0; e < echips.length; e++) {
      echips[e].addEventListener('click', function () {
        applyExample(this.getAttribute('data-example'));
      });
    }
    var copyBtn = document.getElementById('gtw-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        if (!state.lastResult) return;
        var msg = document.getElementById('gtw-copy-msg');
        copyText(buildSummary(state.lastResult)).then(function (ok) {
          if (msg) msg.textContent = ok ? '요약을 복사했어요. 카톡·문자에 붙여 넣어 보세요.' : '복사가 잘 안 됐어요. 한 번 더 눌러 주세요.';
          setBtnText(copyBtn, ok ? '복사됐어요 ✓' : '다시 눌러 주세요');
        });
      });
    }
    var resetBtn = document.getElementById('gtw-reset');
    if (resetBtn) resetBtn.addEventListener('click', reset);

    window.addEventListener('message', function (e) {
      if (ALLOWED_ORIGINS.indexOf(e.origin) === -1) return;
      var d = e.data;
      if (d && d.type === 'calc-hub:example' && d.widget === 'gold-tax') applyExample(d.example);
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', postHeight);
      window.addEventListener('load', postHeight);
    }
    if (typeof ResizeObserver === 'function') {
      try {
        var root = document.getElementById('gtw-root') || document.body;
        new ResizeObserver(function () { postHeight(); }).observe(root);
      } catch (e) { /* ignore */ }
    }
  }

  function init() {
    if (typeof document === 'undefined') return null;
    state.cfg = getConfig();
    if (!document.getElementById('gtw-root')) return null;
    applyDefaults();
    var saved = loadState();
    if (saved) {
      applyState(saved);
      var rb = document.getElementById('gtw-restored');
      if (rb) { rb.hidden = false; setTimeout(function () { rb.hidden = true; }, 7000); }
    }
    bind();
    return renderDom();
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
    render: renderDom,
    getLastResult: function () { return state.lastResult; },
    POST_MESSAGE_TYPE: POST_MESSAGE_TYPE,
    FALLBACK_ASSUMPTIONS: FALLBACK_ASSUMPTIONS,
    FALLBACK_DEFAULTS: FALLBACK_DEFAULTS
  };
});
