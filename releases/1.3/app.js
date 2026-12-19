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
  return String(value).replace(/^(≈?[+-]?)([0-9]+)/, (_, sign, digits) =>
    sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

function drawBenchmark(family) {
  const cohort = rows.filter(r => r.family === family);
  const beatPublic = cohort.filter(r => r.publicRelation === "ahead").length;
  const matchPublic = cohort.filter(r => r.publicRelation === "equal").length;
  const totalBreaks = cohort.filter(r => r.packageRelation === "ahead").length;
  const packageOnly = cohort.filter(r => r.packageRelation === "ahead" &&
    r.publicRelation !== "ahead" && r.publicRelation !== "equal").length;
  const remaining = cohort.length - beatPublic - matchPublic - packageOnly;
  const label = familyName[family] + ": " + beatPublic + " beat the newest public BKS, " +
    matchPublic + " match the newest public BKS, " + packageOnly + " beat the package only, " +
    remaining + " other; " + totalBreaks + " beat the package in total; " + cohort.length + " registered.";
  const line = el("div", null, "chart-line");
  line.setAttribute("role", "img");
  line.setAttribute("aria-label", label);
  line.title = label;
  const track = el("div", null, "chart-track");
  for (const [cls, count] of [["public-beat", beatPublic], ["public-match", matchPublic],
    ["package-only", packageOnly], ["other", remaining]]) {
    if (count > 0) {
      const segment = el("i", null, cls);
      segment.style.flexGrow = count;
      track.append(segment);
    }
  }
  const count = el("span", null, "chart-count");
  count.append(el("b", beatPublic, "count-beat"), el("span", " · "), el("b", matchPublic, "count-match"),
    el("span", " / "), el("b", totalBreaks, "count-package"), el("span", " / " + cohort.length));
  count.title = beatPublic + " beat / " + matchPublic + " match the newest public BKS; " +
    totalBreaks + " beat package / " + cohort.length + " total";
  line.append(el("span", familyName[family], "chart-name"), track, count);
  $("chart").append(line);
}
// Count the instance once even when both submissions beat the v38 baseline.
const hasMipPrimalGain = p => p.toleranceGain || p.primalGain;

function drawMiplib(progress) {
  const labels = {
    primal: "Primal gains", dual: "Dual gains", optimal: "Optimal",
    infeasible: "Infeasible"
  };
  const definitions = {
    primal: "Beat the MIPLIB v38 BKS at either 10⁻⁵ or zero tolerance",
    dual: "Improved the initial lower bound on the original model",
    optimal: "Zero-tolerance primal and dual with a relative gap below 10⁻⁶",
    infeasible: "Proved infeasible on the exact model"
  };
  const order = ["optimal", "infeasible", "primal", "both", "dual", "unresolved"];
  // Assign one position per instance. Gains remain independent of proof status.
  const points = rows.filter(r => r.family === "miplib").map(r => {
    const result = progress[r.name];
    const { status, dualImproved: dual } = result;
    const primal = hasMipPrimalGain(result);
    const gain = primal && dual ? "both" : primal ? "primal" : dual ? "dual" : "unresolved";
    const kind = status === "unresolved" ? gain : status;
    const description = [labels[status], primal && "Primal gain", dual && "Dual gain"].filter(Boolean).join(" · ") || "No gain";
    return { name: r.name, status, primal, dual, kind, description };
  }).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const matches = (p, key) => !key || p.status === key || p[key] === true;
  const count = key => points.filter(p => matches(p, key)).length;
  const panel = $("mip-panel"), map = $("mip-map"), toggle = $("mip-toggle");
  const grid = $("mip-dots"), readout = $("mip-readout"), reset = $("mip-reset");
  const metrics = new Map();
  let active = "", cursor = 0;

  $("mip-total").textContent = points.length + " instances";
  $("mip-closed").textContent = (count("optimal") + count("infeasible")) + " closed";
  for (const item of $("mip-legend").querySelectorAll("span[data-kind]")) {
    const key = item.dataset.kind;
    item.textContent = labels[key] + " " + count(key);
    item.title = definitions[key];
  }
  for (const [key, label] of Object.entries(labels)) {
    const button = el("button", null, "mip-metric");
    button.type = "button";
    button.dataset.kind = key;
    button.title = definitions[key];
    button.setAttribute("aria-controls", "mip-map");
    button.setAttribute("aria-pressed", "false");
    button.append(el("strong", count(key)), el("span", label));
    $("mip-metrics").append(button);
    button.onclick = () => display(true, active === key ? "" : key);
    metrics.set(key, button);
  }

  const hints = "Hover or tap a dot to inspect an instance.";
  function inspect(i) {
    const p = points[i];
    readout.replaceChildren(el("strong", p.name), el("span", p.description));
  }
  function moveTo(i) {
    grid.children[cursor].tabIndex = -1;
    cursor = i;
    grid.children[i].tabIndex = 0;
    grid.children[i].focus({ preventScroll: true });
    inspect(i);
  }
  points.forEach((p, i) => {
    const dot = el("button", null, "mip-dot");
    dot.type = "button";
    dot.dataset.kind = p.kind;
    dot.setAttribute("aria-label", p.name + " · " + p.description);
    dot.tabIndex = i === 0 ? 0 : -1;
    dot.onpointerenter = () => inspect(i);
    dot.onfocus = () => inspect(i);
    dot.dataset.evItem = "miplib/" + p.name;
    dot.onclick = () => moveTo(i);
    grid.append(dot);
  });
  grid.onpointerleave = () => {
    if (grid.contains(document.activeElement)) inspect(cursor);
    else readout.textContent = hints;
  };
  grid.onkeydown = event => {
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const next = { ArrowRight: cursor + 1, ArrowLeft: cursor - 1, ArrowDown: cursor + columns,
      ArrowUp: cursor - columns, Home: 0, End: points.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    moveTo(Math.min(points.length - 1, Math.max(0, next)));
    grid.children[cursor].scrollIntoView({ block: "nearest", behavior: "instant" });
  };

  for (const [kind, label] of [["primal", "Primal only"], ["both", "Both gains"],
    ["dual", "Dual only"], ["unresolved", "No gain"]]) {
    const item = el("li", label + " " + points.filter(p => p.kind === kind).length);
    item.dataset.kind = kind;
    $("mip-legend").append(item);
  }
  function display(open, key = "") {
    active = key;
    map.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.firstElementChild.textContent = open ? "Hide instance map" : "Show instance map";
    for (const [k, button] of metrics) button.setAttribute("aria-pressed", String(k === key));
    reset.hidden = !key;
    $("mip-caption").textContent = key ? count(key) + " of " + points.length + " highlighted" : "";
    points.forEach((p, i) => {
      grid.children[i].classList.toggle("dimmed", !matches(p, key));
    });
    grid.children[cursor].tabIndex = -1;
    cursor = points.findIndex(p => matches(p, key));
    if (cursor < 0) cursor = 0;
    grid.children[cursor].tabIndex = 0;
    readout.textContent = hints;
  }
  toggle.onclick = () => display(map.hidden);
  reset.onclick = () => { display(true); toggle.focus({ preventScroll: true }); };
  panel.hidden = false;
}
const hasMipMap = Object.keys(snapshot.miplibProgress || {}).length > 0;
if (hasMipMap) drawMiplib(snapshot.miplibProgress);
families.forEach(drawBenchmark);

for (const [value, title] of [[rows.length, "Open instances"],
  [[rows.filter(r => r.publicRelation === "ahead").length,
    rows.filter(r => r.publicRelation === "equal").length], "Beat / Match the newest public BKS"],
  [rows.filter(r => r.packageRelation === "ahead").length, "Beat the package BKS"]]) {
  const node = el("div", null, "stat");
  const amount = el("strong");
  if (Array.isArray(value)) {
    amount.append(el("span", value[0], "count-beat"), document.createTextNode(" · "),
      el("span", value[1], "count-match"));
  } else amount.textContent = value;
  node.append(amount, el("small", title));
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
const assignments = snapshot.optimalSolutions || {};
const exactCount = Object.keys(assignments).length;
const exactFilter = $("exact-filter");
function assignmentFor(r) {
  const p = progressFor(r);
  return p?.status === "optimal" && p.gap === "0" && p.primal === p.dual ? assignments[r.name] : null;
}
function assignmentLink(r, file, compact = false) {
  const filename = r.name + "." + file.format;
  const bytes = file.bytes;
  const size = bytes < 1024 ? bytes + " B" : bytes < 1048576
    ? (bytes / 1024).toFixed(1) + " KiB" : (bytes / 1048576).toFixed(1) + " MiB";
  const link = el("a", null, "primal-file");
  link.href = new URL("solutions/miplib/" + encodeURIComponent(filename), siteRoot);
  link.download = filename;
  // Browsers may ignore download for local files. Keep the offline catalogue open.
  if (location.protocol === "file:") {
    link.target = "_blank";
    link.rel = "noopener";
  }
  link.title = "Download optimal solution · " + filename + " · " + size;
  link.setAttribute("aria-label", "Download optimal solution for " + r.name + " (" + file.format + ", " + size + ")");
  link.append(el("span", (compact ? "." : "Download .") + file.format));
  if (!compact) link.append(el("small", size));
  return link;
}
const mipFilters = {
  "mip-optimal": ["Optimal", p => p.status === "optimal"],
  "mip-exact": ["Exact solutions", (_, r) => !!assignmentFor(r)],
  "mip-infeasible": ["Infeasible", p => p.status === "infeasible"],
  "mip-primal-any": ["Primal gains · 10⁻⁵ or 0", hasMipPrimalGain],
  "mip-tolerant": ["Primal gains · 10⁻⁵", p => p.toleranceGain],
  "mip-primal": ["Primal gains · 0", p => p.primalGain],
  "mip-dual": ["Dual gains · 0", p => p.dualImproved],
  "mip-feasible": ["All zero-tolerance primals", p => p.primal != null]
};
const cvFilter = new Option("CVRPLib · Published BKS", "cvrp-published");
if (rows.some(r => r.cvrplibCollection)) $("status").append(cvFilter);
const mipOptions = el("optgroup");
mipOptions.label = "MIPLIB results";
if (hasMipMap) {
  $("status").firstElementChild.textContent = "All results";
  for (const [value, [label]] of Object.entries(mipFilters)) {
    if (value === "mip-exact" && !exactCount) continue;
    mipOptions.append(new Option(label, value));
  }
  $("status").append(mipOptions);
}
function progressFor(r) {
  return r.family === "miplib" ? snapshot.miplibProgress?.[r.name] : null;
}
function showBounds() {
  return hasMipMap && (query.family === "all" || query.family === "miplib");
}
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
exactFilter.querySelector("b").textContent = exactCount;
exactFilter.onclick = () => {
  $("search").value = "";
  change({ status: query.status === "mip-exact" ? "all" : "mip-exact", keyword: "" });
};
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
  td.colSpan = showBounds() ? 7 : 5;
  function pair(k, value) {
    const dd = el("dd");
    if (value instanceof Node) dd.append(value); else dd.textContent = value;
    dl.append(el("dt", k), dd);
  }
  pair("Objective", r.sense === "minimize" ? "Minimize" : "Maximize");
  if (r.verificationPolicy && hasBreakthrough(r)) pair("Primal verification", r.verificationPolicy);
  const progress = progressFor(r);
  if (progress) {
    pair("MIPLIB v38 BKS", objective(progress.v38));
    if (progress.primal != null) pair("Primal · 0 tolerance", objective(progress.primal));
    if (progress.dual != null) {
      pair("Initial lower bound", objective(progress.baseline));
      pair("Dual · 0 tolerance", objective(progress.dual));
    }
    if (progress.status === "optimal") {
      pair("Optimal", "Relative gap " + progress.gap + " (below 10⁻⁶). Only zero-tolerance bounds are used.");
      const file = assignmentFor(r);
      if (file) pair("Optimal solution", assignmentLink(r, file));
    } else if (progress.status === "infeasible") {
      pair("Infeasible", "Infeasibility proved on the original model at zero tolerance.");
    }
  }
  if (r.miplibCollection?.collected) {
    pair("MIPLIB collection", sourceLink({name: "Caihua Chen / EvolveOR · " + dateLabel(r.miplibCollection.checked_at), url: r.miplibCollection.url}));
    pair("MIPLIB standing", r.miplibCollection.current_best ? "Current best known (including ties)" : "Rank " + r.miplibCollection.rank);
    pair("MIPLIB reported objective", objective(r.miplibCollection.displayed_objective));
    pair("MIPLIB best reported objective", objective(r.miplibCollection.best_displayed_objective));
    pair("Ranking basis", "Official displayed Objective; best entry per submitter party; ties share rank. This is not a proof of global optimality.");
    pair("Comparison basis", r.miplibCollection.current_best
      ? "Beat when our qualifying objective is better than the newest public BKS; otherwise Match, following MIPLIB's Best known label (including ties)."
      : "Current qualifying objective compared numerically with the newest public BKS; this listing does not force a match.");
  } else if (r.miplibCollection) {
    pair("MIPLIB collection", sourceLink({name: "No EvolveOR submission found · " + dateLabel(r.miplibCollection.checked_at), url: r.miplibCollection.url}));
    pair("Listing meaning", "No entry credited to Caihua Chen / EvolveOR was found on the checked page. This is not an official rejection or a feasibility verdict. Project verification is recorded separately.");
  }
  if (r.cvrplibCollection) {
    const c = r.cvrplibCollection;
    pair("CVRPLib record", sourceLink({name: "Chengxi She / EvolveOR · " + dateLabel(c.published_at), url: c.url}));
    pair("BKS at publication", objective(c.previous) + " → " + objective(c.objective));
    pair("CVRPLib standing", c.current_best ? "Best known on " + dateLabel(c.checked_at) : "Previously held the BKS");
  }
  for (const record of r.publicRecords) {
    const value = el("span");
    value.append(sourceLink(record), document.createTextNode(" · " + objective(record.objective)));
    if (record.snapshot_date) value.append(document.createTextNode(" · source snapshot " + dateLabel(record.snapshot_date)));
    pair("External record", value);
  }
  if (r.referenceNote) pair("Reference details", r.referenceNote);
  if (hasBreakthrough(r)) {
    if (r.acceptedScore != null) pair("Breakthrough score", r.acceptedScore);
    if (r.acceptedReference != null || r.bestFeasible) {
      pair("Breakthrough verifier BKS", objective(r.acceptedReference ?? r.bks));
    }
    if (r.bestFeasible) {
      const point = r.bestFeasible;
      pair("Best feasible solution", objective(point.objective) + " · Score " + (point.score ?? "—"));
      if (point.reference != null) pair("Best feasible verifier BKS", objective(point.reference));
    }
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

function instanceCell(r, open, progress) {
  const ident = r.family + "/" + r.name;
  const name = el("td", null, "instance-name"), toggle = el("button", r.name, "inst");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.dataset.evItem = ident;
  toggle.onclick = () => {
    query.open = open ? "" : ident;
    render();
    [...$("rows").querySelectorAll(".inst")].find(b => b.textContent === r.name)?.focus({ preventScroll: true });
  };
  name.append(toggle, el("span", familyName[r.family], "family"));
  if (progress && progress.status !== "unresolved") {
    const optimal = progress.status === "optimal";
    const badge = el("span", optimal ? "Optimal" : "Infeasible", "result-tag " + progress.status);
    badge.title = optimal ? "Zero-tolerance primal and dual · Gap " + progress.gap +
      " < 10⁻⁶" : "Infeasible on the original model at zero tolerance";
    const file = assignmentFor(r);
    if (file) {
      const actions = el("div", null, "optimal-actions");
      actions.append(badge, assignmentLink(r, file, true));
      name.append(actions);
    } else {
      name.append(badge);
    }
  }
  if (r.miplibCollection?.collected) {
    const status = r.miplibCollection;
    const badge = el("a", status.current_best ? "MIPLIB · Best known" : status.top_three ? "MIPLIB · Top 3" : "MIPLIB · Listed", "miplib-badge");
    badge.href = status.url;
    badge.target = "_blank";
    badge.rel = "noopener noreferrer";
    badge.title = "Caihua Chen / EvolveOR; " + dateLabel(status.checked_at) + ". Official displayed values; ties included.";
    name.append(badge);
  } else if (r.miplibCollection) {
    const badge = el("span", "No EvolveOR listing", "miplib-badge unlisted");
    badge.title = "No submission credited to Caihua Chen / EvolveOR on the checked MIPLIB page · " + dateLabel(r.miplibCollection.checked_at) + ". Listing status does not determine feasibility or explain why a result is absent.";
    name.append(badge);
  }
  if (r.cvrplibCollection) {
    const c = r.cvrplibCollection;
    const badge = sourceLink({name: c.current_best ? "CVRPLib · Best known" : "CVRPLib · Listed", url: c.url});
    badge.className = "miplib-badge";
    badge.title = "EvolveOR · " + dateLabel(c.published_at) + " · " + objective(c.previous) + " → " + objective(c.objective);
    badge.setAttribute("aria-label", r.name + " · " + badge.textContent + " · View official bound history");
    name.append(badge);
  }
  return name;
}

function acceptedValue(r) {
  const accepted = el("td", null, "numeric accepted has-result");
  accepted.append(el("strong", objective(r.formal), "accepted-value"));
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
  if (r.bestFeasible) {
    accepted.append(el("small", "Best feasible " + objective(r.bestFeasible.objective)
      + " · Score " + (r.bestFeasible.score ?? "—"), "score-note"));
  }
  return accepted;
}

function primalComparison(r) {
  const compare = el("td", null, "comparisons");
  for (const [key, title, kind] of [["packageRelation", "package BKS", "package"], ["publicRelation", "newest public BKS", "public"]]) {
    if (relations[r[key]]) compare.append(el("span", relations[r[key]] + " " + title, "pill " + (r[key] === "ahead" ? kind : "tie")));
  }
  if (!compare.children.length) compare.textContent = r.publicRelation === "behind" ? "Above public BKS" : "—";
  return compare;
}

function boundValue(value) {
  const cell = el("td", null, "numeric accepted has-result");
  cell.append(el("strong", objective(value), "accepted-value"));
  return cell;
}

function dualComparison(p) {
  const cell = el("td", null, "comparisons");
  if (p.baseline == null) return el("td", "—");
  const label = { ahead: "Raised lower bound", equal: "Matched lower bound", behind: "Below initial bound" };
  cell.append(el("span", label[p.dualRelation], p.dualImproved ? "pill raised" : "pill tie"),
    el("small", "Initial LB " + objective(p.baseline), "cell-date"));
  return cell;
}

function resultRow(r) {
  const p = progressFor(r), open = query.open === r.family + "/" + r.name;
  const name = instanceCell(r, open, p);
  const packageBks = datedObjective(r.bks, r.packageDate);
  const publicBks = datedObjective(r.external, r.publicDate || snapshot.referenceDate, r.publicSources, r.unbounded);
  packageBks.classList.add("package-ref");
  publicBks.classList.add("public-ref");
  if (p?.differentV38) publicBks.append(el("small", "v38 · " + objective(p.v38), "cell-date v38"));
  const group = [];
  function add(kind, label, tolerance, value, comparison) {
    const tr = el("tr", null, group.length ? "result-part" : "result-start");
    tr.dataset.result = kind;
    if (!group.length) tr.append(name);
    if (showBounds()) {
      const tag = el("td", null, "result-type");
      tag.append(el("span", label, "result-tag " + kind));
      const tol = el("td", tolerance, "result-tolerance");
      if (kind === "tolerant") tol.title = "Passed the MIPLIB solchecker checks at 10⁻⁵";
      tr.append(tag, tol);
    }
    tr.append(value);
    value.classList.add("result-value");
    comparison.classList.add("result-comparison");
    if (!group.length) tr.append(packageBks, publicBks);
    tr.append(comparison);
    group.push(tr);
  }
  if (hasBreakthrough(r)) {
    const gains = p ? p.toleranceGain : r.publicRelation === "ahead";
    add(p ? "tolerant" : "standard", gains ? "Primal gains" : "Primal", p ? "10⁻⁵ pass" : "Task rules",
      acceptedValue(r), primalComparison(r));
  }
  if (p?.primal != null) {
    add("primal", p.primalGain ? "Primal gains" : "Primal", "0", boundValue(p.primal), primalComparison(p));
  }
  if (p?.dual != null) {
    add("dual", p.dualImproved ? "Dual gains" : "Dual", "0", boundValue(p.dual), dualComparison(p));
  }
  if (p?.status === "infeasible") {
    add("infeasible", "Proof", "0", boundValue("Infeasible"), el("td", "—"));
  }
  if (!group.length) add("empty-result", "—", "—", el("td", "—", "numeric"), el("td", "—"));
  for (const cell of [name, packageBks, publicBks]) cell.rowSpan = group.length;
  if (open) group.push(details(r));
  return group;
}

function render() {
  if (query.family === "all") query.ranking = "public";
  $("ranking").value = query.ranking;
  mipOptions.hidden = !showBounds();
  cvFilter.hidden = query.family !== "cvrp" && query.family !== "all";
  if (cvFilter.hidden && query.status === cvFilter.value) query.status = "all";
  if (!showBounds() && mipFilters[query.status]) query.status = $("status").value = "all";
  const exact = query.status === "mip-exact";
  exactFilter.hidden = !showBounds() || !exactCount;
  exactFilter.setAttribute("aria-pressed", String(exact));
  exactFilter.querySelector("span").textContent = exact ? "Clear filter" : "View exact solutions";
  exactFilter.querySelector("b").hidden = exact;
  $("exact-note").hidden = !exact;
  $("status").value = query.status;
  $("results-table").classList.toggle("with-bounds", showBounds());
  $("result-heading").textContent = showBounds() ? "Our result" : "Our breakthrough";
  for (const b of $("families").children) b.setAttribute("aria-pressed", String(b.dataset.family === query.family));
  const keyword = query.keyword.trim().toLowerCase();
  const [which, target] = query.status.split("-");
  const matches = rows.filter(r => {
    if ((query.family !== "all" && query.family !== r.family) || !r.name.toLowerCase().includes(keyword)) return false;
    if (query.status === cvFilter.value) return !!r.cvrplibCollection;
    if (which === "mip") return progressFor(r) && mipFilters[query.status][1](progressFor(r), r);
    return which === "all" || (hasBreakthrough(r) && r[which + "Relation"] === target);
  });
  matches.sort((a, b) => CatalogOrder.compare(a, b, query.family, query.ranking, snapshot.miplibProgress));
  $("ranking").closest("label").hidden = query.family === "miplib" || query.family === "all";
  $("ranking-fixed").hidden = query.family !== "all";
  if (showBounds()) $("ranking-fixed").textContent = "Optimal → Infeasible → Others";
  const priority = showBounds() ? "Optimal first, then Infeasible, then all other instances. " : "";
  const gainBasis = query.ranking === "package" ? "package BKS" : "newest public BKS";
  $("sort-description").textContent = (exact ? "" : priority) + (query.family === "miplib"
    ? "Within each group, instances that beat the public BKS come first, followed by ties and package-only gains. MIPLIB standing and relative gain break ties."
    : (showBounds() ? "Each group is ranked by " : "Ranked by ") + "relative gain over " + gainBasis + ", highest first.");
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  query.page = Math.max(1, Math.min(query.page, pages));
  const offset = (query.page - 1) * pageSize;
  const fragment = document.createDocumentFragment();
  for (const r of matches.slice(offset, offset + pageSize)) fragment.append(...resultRow(r));
  if (!matches.length) {
    const tr = el("tr");
    const td = el("td", "No results match these filters.", "empty");
    td.colSpan = showBounds() ? 7 : 5; tr.append(td); fragment.append(tr);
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
