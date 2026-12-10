// 광고 (기능명세 3절): 결과·오답노트 화면 아래 배너 1개만. 문제 풀이 중에는 숨김. 전면 광고 없음.
// 앱(Capacitor)에서는 @capacitor-community/admob 9.0.0 배너, 웹 미리보기에서는 빈 자리 상자만 보인다.
// 동의(UMP): 광고 초기화 전에 requestConsentInfo → 필요하면 showConsentForm. canRequestAds가 false면 광고를 부르지 않는다.
// 출시 빌드 때 RELEASE를 true로 바꾼다(실제 광고 ID 사용, 시험 모드 끔). Manifest APPLICATION_ID도 실제 앱 ID로.
(function () {
  'use strict';
  const RELEASE = true;
  const TEST_BANNER = 'ca-app-pub-3940256099942544/6300978111'; // 구글 공식 시험용 배너 ID
  const REAL = { result: 'ca-app-pub-2993099854896992/5014671762', wrong: 'ca-app-pub-2993099854896992/8355538013' };
  const PLACES = ['result', 'wrong'];
  const cap = window.Capacitor;
  const plug = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.AdMob;
  let ready = null, shown = false, created = null, slot = null, canAds = false, privacyReq = false;

  function webSlot() {
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'adslot';
      slot.setAttribute('aria-hidden', 'true');
      slot.textContent = '광고 자리';
      slot.style.cssText = 'position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:100%;max-width:480px;height:60px;display:none;align-items:center;justify-content:center;background:#F3F4F6;border-top:1px dashed #C9CDD2;color:#8B9199;font-size:13px;z-index:5';
      document.body.append(slot);
    }
    return slot;
  }
  async function consent() {
    try {
      let info = await plug.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === 'REQUIRED') info = await plug.showConsentForm();
      canAds = !!info.canRequestAds;
      privacyReq = info.privacyOptionsRequirementStatus === 'REQUIRED';
    } catch (e) {
      // 동의 정보를 못 받으면 이전에 받은 동의 기준으로만 판단한다(UMP 권장). 모르면 광고를 부르지 않는다.
      canAds = false;
    }
  }
  function init() {
    if (!ready) ready = (async () => {
      await consent();
      if (canAds) await plug.initialize({ initializeForTesting: !RELEASE }).catch(() => { canAds = false; });
    })();
    return ready;
  }
  async function show(place) {
    if (!PLACES.includes(place) || shown) return;
    shown = true;
    if (!plug) { webSlot().style.display = 'flex'; return; }
    try {
      await init();
      if (!shown || !canAds) return;
      if (created === place) { await plug.resumeBanner(); return; }
      if (created) await plug.removeBanner();
      await plug.showBanner({ adId: RELEASE ? REAL[place] : TEST_BANNER, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !RELEASE });
      created = place;
    } catch (e) { /* 광고 실패는 앱 사용을 막지 않는다 */ }
  }
  async function hide() {
    if (!shown) return;
    shown = false;
    if (!plug) { webSlot().style.display = 'none'; return; }
    try { if (created) await plug.hideBanner(); } catch (e) { }
  }
  // 설정 화면 '광고 개인정보 설정' 버튼(유럽 등 필요한 지역에서만 보임)
  async function privacyOptions() {
    if (!plug) return;
    try { await plug.showPrivacyOptionsForm(); await consent(); } catch (e) { }
  }
  if (plug) init();
  window.AppAds = { show, hide, isShown: () => shown, privacyRequired: () => privacyReq, privacyOptions };
})();