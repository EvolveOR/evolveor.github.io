// EvolveOR · optional, cookieless page counts for the public GitHub site.
(() => {
  "use strict";
  if (location.origin !== "https://evolveor.github.io" || window.top !== window || window.evoViewsReady) return;
  window.evoViewsReady = true;
  const endpoint = "https://8.133.236.211/v1/";
  const path = location.pathname.replace(/\/index\.html$/, "/");
  const footer = document.querySelector("footer .wrap");
  if (!footer || !/^\/(?:releases\/1\.\d+\/)?(?:news\/[\w-]+\.html)?$/.test(path)) return;
  const internal = "evolveor.noTrack";
  const auto = "evolveor.versionReload";
  const browserOptOut = navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  let excluded = false, automatic = false;
  try {
    if (location.hash === "#no-track") localStorage.setItem(internal, "1");
    excluded = localStorage.getItem(internal) === "1";
    automatic = Number(sessionStorage.getItem(auto)) > Date.now();
    sessionStorage.removeItem(auto);
  } catch { excluded = true; }

  const bar = document.createElement("div");
  bar.className = "ev-traffic";
  bar.innerHTML = '<span hidden class="ev-count">Total views <b></b> <span aria-hidden="true">·</span> Today <b></b></span>' +
    '<details><summary>Analytics</summary><div>Today starts at midnight in Shanghai (UTC+8). ' +
    'We use cookieless analytics for page views, referring sites, approximate visitor counts, instance views and solution clicks. ' +
    'Search terms and URL parameters are excluded. <button type="button"></button></div></details>';
  footer.insertBefore(bar, footer.lastElementChild);
  const button = bar.querySelector("button");
  const counter = bar.querySelector(".ev-count");
  const numbers = counter.querySelectorAll("b");
  const release = document.querySelector("header .release-picker, header .report-release");
  const badge = document.createElement("span");
  badge.className = "ev-views";
  badge.hidden = true;
  badge.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.2"/></svg><span></span>';
  if (release) {
    const group = document.createElement("div");
    group.className = "ev-release";
    release.replaceWith(group);
    group.append(release, badge);
  }
  function preference() {
    button.disabled = browserOptOut;
    button.textContent = browserOptOut ? "Disabled by your browser" :
      excluded ? "Enable analytics on this browser" : "Exclude this browser";
  }
  preference();
  button.onclick = () => {
    try {
      if (excluded) localStorage.removeItem(internal);
      else localStorage.setItem(internal, "1");
      excluded = !excluded;
      preference();
    } catch { button.textContent = "Storage disabled · analytics off"; }
  };
  window.addEventListener("storage", e => {
    if (e.key === internal) { excluded = e.newValue === "1"; preference(); }
  });
  const options = {credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store"};
  function send(event, item) {
    if (excluded || browserOptOut || navigator.webdriver) return;
    const data = {p:path, lang:navigator.language, screen:screen.width + "x" + screen.height};
    if (event) {
      if (!/^(miplib|jsp|cvrp|minlp)\/[\w.-]{1,120}$/.test(item)) return;
      data.event = event;
      data.item = item;
    } else if (document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if (ref.protocol.startsWith("http") && ref.hostname !== location.hostname) data.ref = ref.hostname;
      } catch { /* No usable referrer. */ }
    }
    fetch(endpoint + "event", {...options, method:"POST", keepalive:true,
      body:JSON.stringify(data)}).catch(() => {});
  }
  const day = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Shanghai"});
  let updated = 0, started = false;
  async function totals() {
    if (Date.now() - updated < 55000) return;
    updated = Date.now();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4500);
    try {
      const res = await fetch(endpoint + "views", {...options, signal:ctl.signal});
      if (!res.ok) throw Error();
      const s = await res.json();
      const stamp = new Date(res.headers.get("Date") || Date.now());
      if (![s.today,s.total,s.asof].every(Number.isSafeInteger) || s.today < 0 || s.total < s.today ||
          day.format(stamp) !== s.day || Math.abs(+stamp - s.asof * 1000) > 180000) throw Error();
      numbers[0].textContent = s.total.toLocaleString("en-US");
      numbers[1].textContent = s.today.toLocaleString("en-US");
      badge.lastElementChild.textContent = numbers[0].textContent;
      badge.title = "Total site views: " + numbers[0].textContent + " · Today: " + numbers[1].textContent;
      badge.setAttribute("aria-label", badge.title);
      badge.setAttribute("role", "img");
      counter.hidden = badge.hidden = false;
    } catch { counter.hidden = badge.hidden = true; }
    finally { clearTimeout(timer); }
  }
  function visible() {
    if (document.visibilityState !== "visible" || document.prerendering) return;
    if (!started) {
      started = true;
      if (!automatic) send();
    }
    totals();
  }
  document.addEventListener("click", e => {
    const target = e.target.closest?.("button[data-ev-item], a.primal-file[download]");
    if (!target || !started) return;
    if (target.hasAttribute("download")) send("solution-click", "miplib/" + target.download.replace(/\.[^.]+$/, ""));
    else if (target.getAttribute("aria-expanded") !== "true") send("instance-view", target.dataset.evItem);
  }, true);
  document.addEventListener("visibilitychange", visible);
  document.addEventListener("prerenderingchange", visible);
  setInterval(visible, 60000);
  visible();
})();
