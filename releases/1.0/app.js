"use strict";

// Keep anchor headings below the navigation, including when its rows wrap.
const pageHeader = document.querySelector("body > header");
function updateNavigationHeight() {
  document.documentElement.style.setProperty("--nav-height", pageHeader.getBoundingClientRect().height + "px");
}
updateNavigationHeight();
new ResizeObserver(updateNavigationHeight).observe(pageHeader);

const snapshot = JSON.parse(document.querySelector("#public-data").textContent);
const rows = snapshot.rows;
const families = ["miplib", "cvrp", "jsp", "minlp"];
const familyName = { all: "All", miplib: "MIPLIB", cvrp: "CVRP", jsp: "JSP", minlp: "MINLP" };
const relations = { ahead: "Beats", equal: "Matches" };
const hasBreakthrough = r => r.packageRelation === "ahead" || r.publicRelation === "ahead" || r.score > 0;
const $ = id => document.getElementById(id);

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateLabel = value => value ? dates.format(new Date(value + "T00:00:00Z")) : "Not recorded";

function initNews() {
  const list = $("news-list"), picker = $("news-date"), reset = $("news-reset");
  if (!list || !picker || !reset) return;
  const entries = [...list.querySelectorAll(".news-entry")];
  const status = $("news-status"), empty = $("news-no-results");
  if (!entries.length) {
    picker.disabled = reset.disabled = true;
    status.textContent = "No published news yet.";
    return;
  }
  function sizeWindow() {
    const visible = entries.filter(entry => !entry.hidden);
    // Measure complete rows so changing text lengths or screen widths cannot expose a fourth report.
    const height = visible.slice(0, 3).reduce((sum, entry) => sum + entry.getBoundingClientRect().height, 0);
    list.style.setProperty("--news-window-height", height ? height + "px" : "32rem");
  }
  function filterNews() {
    const selected = picker.value;
    let count = 0;
    for (const entry of entries) {
      entry.hidden = Boolean(selected && entry.querySelector("time").dateTime !== selected);
      if (!entry.hidden) count++;
    }
    empty.hidden = count !== 0;
    reset.disabled = !selected;
    status.textContent = selected
      ? `${count} ${count === 1 ? "report" : "reports"} · ${dateLabel(selected)}`
      : `${count} ${count === 1 ? "report" : "reports"} · Latest first. Scroll for earlier updates.`;
    list.scrollTop = 0;
    sizeWindow();
  }
  picker.addEventListener("change", filterNews);
  reset.addEventListener("click", () => { picker.value = ""; filterNews(); });
  window.addEventListener("resize", sizeWindow);
  if (document.fonts) document.fonts.ready.then(sizeWindow);
  filterNews();
}
initNews();

function objective(value) {
  // Add grouping to the integer part without converting the supplied decimals to float.
  if (value == null) return "—";
  return String(value).replace(/^([+-]?)([0-9]+)/, (_, sign, digits) =>
    sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

function drawBenchmark(family) {
  const cohort = rows.filter(r => r.family === family);
  const both = cohort.filter(r => r.packageRelation === "ahead" && r.publicRelation === "ahead").length;
  const totalBreaks = cohort.filter(r => r.packageRelation === "ahead").length;
  const packageOnly = totalBreaks - both;
  const remaining = cohort.length - totalBreaks;
  const label = familyName[family] + ": " + both + " beat both references, " + packageOnly +
    " beat the package only, " + remaining + " have no recorded result; " + cohort.length + " registered.";
  const line = el("div", null, "chart-line");
  line.setAttribute("role", "img");
  line.setAttribute("aria-label", label);
  line.title = label;
  const track = el("div", null, "chart-track");
  for (const [cls, count] of [["both", both], ["package-only", packageOnly], ["other", remaining]]) {
    if (count > 0) {
      const segment = el("i", null, cls);
      segment.style.flexGrow = count;
      track.append(segment);
    }
  }
  const count = el("span", null, "chart-count");
  count.append(el("b", both), el("span", " / "), el("b", totalBreaks), el("span", " / " + cohort.length));
  count.title = both + " beat both / " + totalBreaks + " beat package (including both) / " + cohort.length + " total";
  line.append(el("span", familyName[family], "chart-name"), track, count);
  $("chart").append(line);
}
families.forEach(drawBenchmark);

for (const [value, title] of [[rows.length, "Open instances"],
  [rows.filter(r => r.packageRelation === "ahead").length, "Beat the package BKS"],
  [rows.filter(r => r.publicRelation === "ahead").length, "Beat the newest public BKS"]]) {
  const node = el("div", null, "stat");
  node.append(el("strong", value), el("small", title));
  $("stats").append(node);
}

// Each historical page is self-contained. Only the navigation catalog is live.
const archivePath = /\/releases\/\d+\.\d+\/(?:index\.html)?$/.test(location.pathname);
const siteRoot = new URL(archivePath ? "../../" : "./", location.href);
function showReleases(entries) {
  const select = $("release-select");
  select.replaceChildren();
  for (const entry of [...entries].reverse()) {
    if (!/^\d+\.\d+$/.test(entry.id)) continue;
    const option = el("option", "V" + entry.id + " (" + entry.date.replace(/-/g, ".") + ")");
    option.value = entry.id;
    select.append(option);
  }
  select.value = snapshot.release;

}
showReleases(snapshot.releaseHistory);
$("release-select").onchange = event => {
  const url = new URL("releases/" + event.target.value + "/", siteRoot);
  if (location.protocol === "file:") url.pathname += "index.html";
  url.search = location.search;
  url.hash = location.hash;
  location.assign(url);
};
async function updateReleaseChoices() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const response = await fetch(new URL("releases.json", siteRoot), { cache: "no-store" });
    if (response.ok) {
      const catalog = await response.json();
      showReleases(catalog.releases);
    }
  } catch (_) { /* The embedded release list remains usable offline. */ }
}
updateReleaseChoices();

const params = new URLSearchParams(location.search);
const query = {
  family: Object.hasOwn(familyName, params.get("family")) ? params.get("family") : "all",
  keyword: params.get("q") || "",
  status: params.get("status") || "all",
  ranking: params.get("rank") === "package" ? "package" : "public",
  page: Math.max(1, parseInt(params.get("page") || "1", 10) || 1),
  open: params.get("instance") || ""
};
const pageSize = 16;
$("search").value = query.keyword;
$("ranking").value = query.ranking;
$("status").value = query.status;
if (!$("status").value) query.status = $("status").value = "all";

function persist() {
  const p = new URLSearchParams();
  for (const [key, value] of [["family", query.family], ["q", query.keyword], ["status", query.status], ["page", query.page], ["instance", query.open]]) {
    if (value && value !== "all" && !(key === "page" && value === 1)) p.set(key, value);
  }
  if (query.ranking === "package") p.set("rank", "package");
  const url = new URL(location.href);
  url.search = p.toString();
  try { history.replaceState(null, "", url); } catch (_) { /* Local file previews can disable history. */ }
}

function change(fields) {
  Object.assign(query, { page: 1, open: "" }, fields);
  render();
}

for (const family of ["all", ...families]) {
  const button = el("button", familyName[family]);
  button.type = "button";
  button.dataset.family = family;
  const cohort = family === "all" ? rows : rows.filter(r => r.family === family);
  const breaks = cohort.filter(r => r.packageRelation === "ahead").length;
  button.append(el("small", breaks + " / " + cohort.length));
  button.setAttribute("aria-label", familyName[family] + ": " + breaks + " breakthroughs out of " + cohort.length + " registered instances");
  button.onclick = () => change({ family });
  $("families").append(button);
}
$("search").oninput = e => change({ keyword: e.target.value });
$("status").onchange = e => change({ status: e.target.value });
$("ranking").onchange = e => change({ ranking: e.target.value });
$("prev").onclick = () => change({ page: query.page - 1 });
$("next").onclick = () => change({ page: query.page + 1 });
$("page-jump").onsubmit = event => {
  event.preventDefault();
  if ($("page-jump").reportValidity()) change({ page: $("page-number").valueAsNumber });
};

function details(r) {
  const tr = el("tr", null, "details"), td = el("td"), dl = el("dl");
  td.colSpan = 5;
  function pair(k, value) {
    const dd = el("dd");
    if (value instanceof Node) dd.append(value); else dd.textContent = value;
    dl.append(el("dt", k), dd);
  }
  pair("Objective", r.sense === "minimize" ? "Minimize" : "Maximize");
  for (const record of r.publicRecords) {
    const value = el("span");
    value.append(sourceLink(record), document.createTextNode(" · " + objective(record.objective)));
    if (record.snapshot_date) value.append(document.createTextNode(" · source snapshot " + dateLabel(record.snapshot_date)));
    pair("External record", value);
  }
  if (r.referenceNote) pair("Reference details", r.referenceNote);
  if (hasBreakthrough(r)) {
    if (r.score != null) pair("Highest original verifier score", r.score);
  }
  td.append(dl);
  tr.append(td);
  return tr;
}

const percentage = new Intl.NumberFormat("en", { maximumSignificantDigits: 4 });
const smallPercentage = new Intl.NumberFormat("en", { notation: "scientific", maximumSignificantDigits: 3 });
function gainLabel(info) {
  if (!info) return "—";
  const n = Number(info.percent);
  return (n > 0 && n < 0.0001 ? smallPercentage : percentage).format(n) + "%";
}

function sourceLink(record) {
  if (!record.url) return el("span", record.name);
  const link = el("a", record.name);
  link.href = record.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function datedObjective(value, day, sources = [], unbounded) {
  const cell = el("td", null, "numeric");
  const label = unbounded ? (unbounded.direction === "below" ? "Unbounded (−∞)" : "Unbounded (+∞)") : objective(value);
  cell.append(el("span", label, "objective-value"));
  if (value == null && !unbounded) return cell;
  const meta = el("small", null, "cell-date");
  const time = el("time", dateLabel(day));
  if (day) time.dateTime = day;
  meta.append(time);
  if (sources.length) {
    meta.append(document.createTextNode(" | "));
    sources.forEach((source, i) => {
      if (i) meta.append(document.createTextNode(" / "));
      meta.append(sourceLink(source));
    });
  }
  cell.append(meta);
  return cell;
}

function resultRow(r) {
  const tr = el("tr"), ident = r.family + "/" + r.name, open = query.open === ident;
  const name = el("td"), toggle = el("button", r.name, "inst");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.dataset.evItem = ident;
  toggle.onclick = () => {
    query.open = open ? "" : ident;
    render();
    [...$("rows").querySelectorAll(".inst")].find(b => b.textContent === r.name)?.focus({ preventScroll: true });
  };
  name.append(toggle, el("span", familyName[r.family], "family"));
  const accepted = el("td", "-", "numeric accepted");
  const compare = el("td", "-", "comparisons");
  const packageBks = datedObjective(r.bks, r.packageDate);
  const publicBks = datedObjective(r.external, snapshot.referenceDate, r.publicSources, r.unbounded);
  tr.append(name, accepted, packageBks, publicBks, compare);
  if (!hasBreakthrough(r)) {
    return open ? [tr, details(r)] : [tr];
  }
  accepted.classList.add("has-result");
  accepted.replaceChildren(el("strong", objective(r.formal), "accepted-value"));
  const usePublic = r.publicRelation === "ahead";
  const gain = usePublic ? r.publicGain : r.packageRelation === "ahead" ? r.packageGain : null;
  if (gain) {
    const reference = usePublic ? "newest public BKS" : "package BKS";
    const note = el("small", null, "gain-note");
    const amount = el("b", "+" + gainLabel(gain), usePublic ? "public-gain" : "package-gain");
    note.append(amount, document.createTextNode(" vs " + reference));
    accepted.append(note);
  }
  const meta = el("small", (r.scoringProtocol === "binary-original" ? "Binary score " : "Score ") + (r.acceptedScore ?? "—"), "score-note");
  if (r.submissionDate) {
    const day = el("time", dateLabel(r.submissionDate));
    day.dateTime = r.submissionDate;
    day.title = "Date this result was published (Beijing time)";
    meta.append(document.createTextNode(" | "), day);
  }
  accepted.append(meta);
  compare.textContent = "";
  for (const [key, title, kind] of [["packageRelation", "package BKS", "package"], ["publicRelation", "newest public BKS", "public"]]) {
    if (relations[r[key]]) compare.append(el("span", relations[r[key]] + " " + title, "pill " + (r[key] === "ahead" ? kind : "tie")));
  }
  return open ? [tr, details(r)] : [tr];
}

function render() {
  for (const b of $("families").children) b.setAttribute("aria-pressed", String(b.dataset.family === query.family));
  const keyword = query.keyword.trim().toLowerCase();
  const [which, target] = query.status.split("-");
  const matches = rows.filter(r => (query.family === "all" || query.family === r.family)
    && r.name.toLowerCase().includes(keyword) && (which === "all" || (hasBreakthrough(r) && r[which + "Relation"] === target)));
  const gainKey = query.ranking === "package" ? "packageGain" : "publicGain";
  matches.sort((a, b) => {
    const aBreak = hasBreakthrough(a), bBreak = hasBreakthrough(b);
    if (aBreak !== bBreak) return aBreak ? -1 : 1;
    if (aBreak) {
      const order = (a[gainKey]?.rank ?? Infinity) - (b[gainKey]?.rank ?? Infinity);
      if (order) return order;
    }
    return families.indexOf(a.family) - families.indexOf(b.family) || a.name.localeCompare(b.name, "en", { numeric: true });
  });
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  query.page = Math.max(1, Math.min(query.page, pages));
  const offset = (query.page - 1) * pageSize;
  const fragment = document.createDocumentFragment();
  for (const r of matches.slice(offset, offset + pageSize)) fragment.append(...resultRow(r));
  if (!matches.length) {
    const tr = el("tr");
    const td = el("td", "No results match these filters.", "empty");
    td.colSpan = 5; tr.append(td); fragment.append(tr);
  }
  $("rows").replaceChildren(fragment);
  $("count").textContent = matches.length ? (offset + 1) + "–" + Math.min(offset + pageSize, matches.length) + " of " + matches.length + " instances" : "0 instances";
  $("page-number").value = query.page;
  $("page-number").max = pages;
  $("page-number").disabled = !matches.length;
  $("page-jump").querySelector("button").disabled = !matches.length;
  $("page").textContent = "/ " + pages;
  $("prev").disabled = query.page === 1;
  $("next").disabled = query.page === pages;
  persist();
}

render();

async function checkVersion() {
  if (document.hidden || !/^https?:$/.test(location.protocol)) return;
  updateReleaseChoices();
  // Each version directory serves its own manifest, including the active version.
  try {
    const response = await fetch("version.json", { cache: "no-store" });
    if (response.ok && (await response.json()).version !== snapshot.version) {
      try { sessionStorage.setItem("evolveor.versionReload", String(Date.now() + 30000)); } catch {}
      location.reload();
    }
  } catch (_) { /* Keep the current complete snapshot available offline. */ }
}
setInterval(checkVersion, 60000);
document.addEventListener("visibilitychange", checkVersion);
