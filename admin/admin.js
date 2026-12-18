"use strict";
/* Nobel Films Admin Dashboard — static draft.
   Security design:
   - No secrets in this file. SUPABASE_URL / ANON_KEY are entered at runtime on the
     Connection screen and kept only in this browser's localStorage.
   - The anon key is public by design; authorization is enforced server-side by
     Supabase Row Level Security (RLS) + owner/aal2 policies. This UI is never trusted.
   - After sign-in, REST calls send: apikey: <anon key> and
     Authorization: Bearer <user session access token>.
   - Access token is kept in sessionStorage (cleared when the tab closes), never localStorage.
   - XSS-safe rendering: DOM is built only with createElement + textContent.
     User/server data is never parsed as markup. No dynamic code execution. */

const CONFIG_KEY = "nf_admin_config";
const SESSION_KEY = "nf_admin_session";

const STATUS_BN = {
  draft: "খসড়া", review: "পর্যালোচনা", approved: "অনুমোদিত", scheduled: "নির্ধারিত",
  published: "প্রকাশিত", unpublished: "অপ্রকাশিত", withdrawn: "প্রত্যাহার",
  queued: "সারিতে", generating: "তৈরি হচ্ছে", validating: "যাচাই হচ্ছে",
  committing: "কমিট হচ্ছে", deploying: "ডিপ্লয় হচ্ছে", confirming: "নিশ্চিত হচ্ছে",
  succeeded: "সফল", failed: "ব্যর্থ", cancelled: "বাতিল",
};

/* Demo data: titles/slugs/dates/featured/source-counts copied from
   ~/workspace/nobel-films-website/data/documentaries.json (7 documentaries).
   Status values below are DEMO placeholders for UI only, not real facts. */
const DEMO_DOCS = [
  { id: "demo-1", slug: "2026-12-13-punch", title_bn: "শেষবারও ‘মা’-কেই পাশে পেয়েছিল পাঞ্চ", title_en: "", publish_date: "2026-12-13", status: "published", featured: false, sources_count: 15, youtube_id: "SsA99ioy6AQ", description_bn: "", description_en: "" },
  { id: "demo-2", slug: "2026-12-14-hasina-diplomacy", title_bn: "তিন পরাশক্তি, এক শেখ হাসিনা — ১৫ বছরের ভারসাম্য ভাঙল কেন?", title_en: "", publish_date: "2026-12-14", status: "published", featured: false, sources_count: 15, youtube_id: "", description_bn: "", description_en: "" },
  { id: "demo-3", slug: "2026-12-15-guo-gangtang", title_bn: "২৪ বছর মোটরসাইকেলে ছেলেকে খুঁজলেন বাবা", title_en: "", publish_date: "2026-12-15", status: "published", featured: false, sources_count: 15, youtube_id: "", description_bn: "", description_en: "" },
  { id: "demo-4", slug: "2026-12-16-yahya", title_bn: "শকুনটা পথ আটকেছিল — ইয়াহিয়ার শেষ ১৪ দিন | বিজয় দিবসের প্রামাণ্যচিত্র", title_en: "", publish_date: "2026-12-16", status: "published", featured: false, sources_count: 15, youtube_id: "", description_bn: "", description_en: "" },
  { id: "demo-5", slug: "2026-12-17-adult-industry", title_bn: "এক কোটি ভিডিও মুছল কেন? অ্যাডাল্ট ইন্ডাস্ট্রির নথিভুক্ত সত্য | Nobel Films", title_en: "", publish_date: "2026-12-17", status: "published", featured: false, sources_count: 15, youtube_id: "", description_bn: "", description_en: "" },
  { id: "demo-6", slug: "2026-12-18-bnp-corruption", title_bn: "বিএনপির দুর্নীতি: হাওয়া ভবনের টাকা সিঙ্গাপুরে? | BNP Corruption | Nobel Films", title_en: "", publish_date: "2026-12-18", status: "published", featured: true, sources_count: 22, youtube_id: "", description_bn: "", description_en: "" },
  { id: "demo-7", slug: "2026-12-19-jamaat", title_bn: "জামায়াতের শুরুই দেশবিরোধিতা থেকে, আজও কি বদলেছে? | Nobel Films", title_en: "", publish_date: "2026-12-19", status: "review", featured: true, sources_count: 15, youtube_id: "", description_bn: "", description_en: "" },
];
const DEMO_JOBS = [
  { id: "demo-job-1", action: "publish", status: "succeeded", attempt: 1, max_attempts: 3, documentary_id: "demo-6", requested_at: "2026-12-18T00:00:00Z", error_message: "" },
  { id: "demo-job-2", action: "publish", status: "failed", attempt: 1, max_attempts: 3, documentary_id: "demo-7", requested_at: "2026-12-19T00:00:00Z", error_message: "DEMO placeholder error" },
  { id: "demo-job-3", action: "homepage_update", status: "queued", attempt: 0, max_attempts: 3, documentary_id: null, requested_at: "2026-12-19T00:00:00Z", error_message: "" },
];
const DEMO_ACTIVITY = [
  { created_at: "2026-12-19T00:00:00Z", action: "demo.view", entity: "documentary", entity_id: "demo-7", detail: "DEMO placeholder" },
];

/* ---------- tiny DOM helpers (XSS-safe) ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function clear(node) { node.replaceChildren(); }
function $(id) { return document.getElementById(id); }

let bannerTimer = null;
function banner(message, kind) {
  const box = $("banner");
  box.textContent = message;
  box.className = "banner" + (kind ? " " + kind : "");
  box.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { box.hidden = true; }, 9000);
}

/* ---------- config & session ---------- */
function defaultConfig() {
  const d = window.NF_ADMIN_CONFIG;
  if (d && typeof d.url === "string" && typeof d.anonKey === "string" &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(d.url) &&
      d.anonKey.length > 20 && d.anonKey.indexOf("PLACEHOLDER") === -1) return { url: d.url, anonKey: d.anonKey };
  return null;
}
function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (cfg && typeof cfg.url === "string" && typeof cfg.anonKey === "string" &&
        /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url) && cfg.anonKey.length > 20) return cfg;
  } catch (e) { /* fall through */ }
  return defaultConfig();
}
function saveConfig(cfg) { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); }
function clearConfig() { localStorage.removeItem(CONFIG_KEY); }

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.access_token && s.expires_at && s.expires_at * 1000 > Date.now()) return s;
  } catch (e) { /* ignore */ }
  return null;
}
function saveSession(s) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

const state = {
  config: loadConfig(),
  session: loadSession(),
  demo: false,
  docs: [],
  jobs: [],
  sources: [],
  corrections: [],
  activity: [],
  homeOrder: [],
  pendingTotp: null, // { factorId } between password step and TOTP verify
};
function isLive() { return Boolean(state.config && state.session && !state.demo); }

/* ---------- Supabase REST / Auth (fetch) ---------- */
async function api(path, options) {
  const opts = options || {};
  const headers = {
    apikey: state.config.anonKey,
    Authorization: "Bearer " + (state.session ? state.session.access_token : state.config.anonKey),
    "Content-Type": "application/json",
  };
  if (opts.prefer) headers.Prefer = opts.prefer;
  const res = await fetch(state.config.url + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  if (!res.ok) {
    const msg = (data && (data.message || data.msg || data.error_description || data.error)) ||
      ("HTTP " + res.status);
    throw new Error(msg + " (" + res.status + ")");
  }
  return data;
}
const rest = (table, query) => "/rest/v1/" + table + (query ? "?" + query : "");

/* ---------- auth flow: password -> TOTP (aal2) ---------- */
async function signIn(email, password) {
  const data = await api("/auth/v1/token?grant_type=password", {
    method: "POST", body: { email, password },
  });
  state.session = {
    access_token: data.access_token, refresh_token: data.refresh_token,
    expires_at: data.expires_at, user: data.user || null, aal: "aal1",
  };
  saveSession(state.session);
  return data;
}
async function listTotpFactors() {
  const data = await api("/auth/v1/factors");
  const all = (data && data.all) || [];
  return all.filter((f) => f.factor_type === "totp" && f.status === "verified");
}
async function verifyTotp(factorId, code) {
  const challenge = await api("/auth/v1/factors/" + encodeURIComponent(factorId) + "/challenge",
    { method: "POST", body: {} });
  const data = await api("/auth/v1/factors/" + encodeURIComponent(factorId) + "/verify", {
    method: "POST", body: { challenge_id: challenge.id, code },
  });
  state.session = {
    access_token: data.access_token, refresh_token: data.refresh_token,
    expires_at: data.expires_at, user: data.user || state.session.user, aal: "aal2",
  };
  saveSession(state.session);
}

async function updatePassword(password) {
  return api("/auth/v1/user", { method: "PUT", body: { password } });
}
async function enrollTotp() {
  return api("/auth/v1/factors", { method: "POST",
    body: { factor_type: "totp", friendly_name: "Nobel Films Admin" } });
}
function parseAuthHash() {
  if (!location.hash || location.hash.length < 2) return null;
  const p = new URLSearchParams(location.hash.slice(1));
  const type = p.get("type");
  const access = p.get("access_token");
  if (!access || ["recovery", "invite", "signup", "magiclink"].indexOf(type) === -1) return null;
  return { type, access_token: access, refresh_token: p.get("refresh_token"),
    expires_at: Math.floor(Date.now() / 1000) + (parseInt(p.get("expires_in") || "3600", 10) || 3600) };
}
async function offerEnrollOrApp() {
  let factors = [];
  try { factors = await listTotpFactors(); } catch (e) { factors = []; }
  if (factors.length) {
    state.pendingTotp = { factorId: factors[0].id };
    $("form-login").hidden = true; $("form-totp").hidden = false; $("totp-code").focus();
    banner("TOTP কোড দিন (aal2) / Enter TOTP for aal2.", "ok");
  } else {
    $("form-login").hidden = true; $("view-enroll").hidden = false;
    banner("এবার TOTP চালু করুন / Now enroll TOTP.", "ok");
  }
}
async function signOut() {
  if (state.config && state.session) {
    try { await api("/auth/v1/logout", { method: "POST", body: {} }); } catch (e) { /* local clear still applies */ }
  }
  clearSession();
  state.session = null;
  state.demo = false;
  showLogin();
  banner("লগ আউট হয়েছে / Signed out.", "ok");
}

/* ---------- view switching ---------- */
const VIEWS = ["docs", "queue", "sources", "homepage", "corrections", "activity", "retry"];
function showLogin() {
  $("view-login").hidden = false;
  $("view-app").hidden = true;
  $("btn-logout").hidden = true;
  $("session-badge").hidden = true;
  updateModeBadge();
}
function showApp() {
  $("view-login").hidden = true;
  $("view-app").hidden = false;
  $("btn-logout").hidden = false;
  const badge = $("session-badge");
  if (state.demo) {
    badge.hidden = true;
  } else {
    badge.hidden = false;
    const email = state.session && state.session.user ? state.session.user.email : "";
    badge.textContent = email + " · " + (state.session ? state.session.aal : "");
    badge.className = "badge" + (state.session && state.session.aal === "aal2" ? " badge-live" : "");
  }
  updateModeBadge();
  switchView("docs");
}
function updateModeBadge() {
  const badge = $("mode-badge");
  if (isLive()) {
    badge.textContent = "লাইভ / Live (RLS)";
    badge.className = "badge badge-live";
  } else {
    badge.textContent = "ডেমো মোড / Demo mode";
    badge.className = "badge badge-demo";
  }
}
function switchView(name) {
  VIEWS.forEach((v) => { $("panel-" + v).hidden = v !== name; });
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.setAttribute("aria-selected", tab.dataset.view === name ? "true" : "false");
  });
  if (name === "queue") renderQueue();
  if (name === "sources") renderSources();
  if (name === "homepage") renderHomepage();
  if (name === "corrections") renderCorrections();
  if (name === "activity") renderActivity();
  if (name === "retry") renderRetryJobs();
}

/* ---------- data loading ---------- */
async function loadAll() {
  if (!isLive()) {
    state.docs = DEMO_DOCS.map((d) => Object.assign({}, d));
    state.jobs = DEMO_JOBS.map((j) => Object.assign({}, j));
    state.sources = [];
    state.corrections = [];
    state.activity = DEMO_ACTIVITY.slice();
  } else {
    const docs = await api(rest("documentaries",
      "select=id,slug,youtube_id,publish_date,status,featured,documentary_translations(lang,title,description),sources(count)" +
      "&order=publish_date.desc"));
    state.docs = (docs || []).map((d) => {
      const tr = d.documentary_translations || [];
      const bn = tr.find((t) => t.lang === "bn") || {};
      const en = tr.find((t) => t.lang === "en") || {};
      return {
        id: d.id, slug: d.slug, youtube_id: d.youtube_id || "",
        publish_date: d.publish_date || "", status: d.status, featured: Boolean(d.featured),
        title_bn: bn.title || "", title_en: en.title || "",
        description_bn: bn.description || "", description_en: en.description || "",
        sources_count: d.sources && d.sources[0] ? d.sources[0].count : 0,
      };
    });
    state.jobs = (await api(rest("publish_jobs",
      "select=id,action,status,attempt,max_attempts,documentary_id,requested_at,error_message" +
      "&order=requested_at.desc&limit=50"))) || [];
    state.corrections = (await api(rest("corrections",
      "select=*&order=created_at.desc&limit=50"))) || [];
    state.activity = (await api(rest("activity_logs",
      "select=created_at,action,entity,entity_id,detail&order=created_at.desc&limit=100"))) || [];
  }
  state.homeOrder = state.docs.filter((d) => d.featured).map((d) => d.id);
  renderDocs();
  fillDocSelects();
}

/* ---------- documentaries list + CRUD ---------- */
function statusBadge(status) {
  const b = el("span", "badge badge-status st-" + status,
    (STATUS_BN[status] || status) + " / " + status);
  return b;
}
function renderDocs() {
  const filter = $("filter-status").value;
  const body = $("docs-body");
  clear(body);
  const rows = state.docs.filter((d) => !filter || d.status === filter);
  $("docs-note").textContent = state.demo
    ? "ডেমো: শিরোনাম/তারিখ documentaries.json থেকে (৭টি); অবস্থা শুধু UI-র জন্য ডেমো প্লেসহোল্ডার। / Demo: titles/dates from documentaries.json; statuses are UI placeholders."
    : "লাইভ ডেটা Supabase থেকে; RLS অনুযায়ী যা দেখার অনুমতি আছে শুধু তাই আসে। / Live data; RLS decides visibility.";
  if (!rows.length) {
    const tr = el("tr"); const td = el("td", null, "কিছু নেই / Nothing here."); td.colSpan = 7;
    tr.appendChild(td); body.appendChild(tr); return;
  }
  rows.forEach((d) => {
    const tr = el("tr");
    tr.appendChild(el("td", null, d.title_bn || "(শিরোনাম নেই)"));
    tr.appendChild(el("td", null, d.slug));
    tr.appendChild(el("td", null, d.publish_date || "—"));
    const tdStatus = el("td"); tdStatus.appendChild(statusBadge(d.status)); tr.appendChild(tdStatus);
    tr.appendChild(el("td", null, d.featured ? "হ্যাঁ / Yes" : "না / No"));
    tr.appendChild(el("td", null, d.sources_count));
    const tdActions = el("td");
    const btn = el("button", "btn btn-sm", "সম্পাদনা / Edit");
    btn.type = "button";
    btn.addEventListener("click", () => openDocForm(d));
    tdActions.appendChild(btn);
    tr.appendChild(tdActions);
    body.appendChild(tr);
  });
}
function openDocForm(doc) {
  const d = doc || { id: "", title_bn: "", title_en: "", slug: "", youtube_id: "",
    publish_date: "", status: "draft", featured: false, description_bn: "", description_en: "" };
  $("doc-id").value = d.id || "";
  $("doc-title-bn").value = d.title_bn || "";
  $("doc-title-en").value = d.title_en || "";
  $("doc-slug").value = d.slug || "";
  $("doc-youtube").value = d.youtube_id || "";
  $("doc-date").value = d.publish_date || "";
  $("doc-status").value = d.status || "draft";
  $("doc-desc-bn").value = d.description_bn || "";
  $("doc-desc-en").value = d.description_en || "";
  $("doc-featured").checked = Boolean(d.featured);
  $("btn-doc-delete").hidden = !d.id;
  $("form-doc").hidden = false;
  $("doc-title-bn").focus();
}
function readDocForm(statusOverride) {
  return {
    id: $("doc-id").value || null,
    title_bn: $("doc-title-bn").value.trim(),
    title_en: $("doc-title-en").value.trim(),
    slug: $("doc-slug").value.trim(),
    youtube_id: $("doc-youtube").value.trim() || null,
    publish_date: $("doc-date").value || null,
    status: statusOverride || $("doc-status").value,
    featured: $("doc-featured").checked,
    description_bn: $("doc-desc-bn").value.trim(),
    description_en: $("doc-desc-en").value.trim(),
  };
}
async function saveDoc(statusOverride) {
  const d = readDocForm(statusOverride);
  if (!d.title_bn || !/^[a-z0-9-]+$/.test(d.slug)) {
    banner("শিরোনাম (বাংলা) ও সঠিক slug আবশ্যক / Title BN and a valid slug are required.", "error");
    return;
  }
  if (state.demo || !isLive()) {
    if (d.id) {
      const i = state.docs.findIndex((x) => x.id === d.id);
      if (i >= 0) state.docs[i] = Object.assign({}, state.docs[i], d);
    } else {
      d.id = "demo-" + Date.now();
      d.sources_count = 0;
      state.docs.unshift(d);
    }
    banner("ডেমো মোডে সংরক্ষিত (সার্ভারে যায়নি) / Saved in demo only.", "ok");
  } else {
    const payload = { slug: d.slug, youtube_id: d.youtube_id, publish_date: d.publish_date,
      status: d.status, featured: d.featured };
    let docId = d.id;
    if (docId) {
      await api(rest("documentaries", "id=eq." + encodeURIComponent(docId)),
        { method: "PATCH", body: payload, prefer: "return=representation" });
    } else {
      const created = await api(rest("documentaries"),
        { method: "POST", body: payload, prefer: "return=representation" });
      docId = created && created[0] ? created[0].id : null;
    }
    if (docId) {
      const translations = [{ documentary_id: docId, lang: "bn", title: d.title_bn, description: d.description_bn || null }];
      if (d.title_en) translations.push({ documentary_id: docId, lang: "en", title: d.title_en, description: d.description_en || null });
      await api(rest("documentary_translations", "on_conflict=documentary_id,lang"), {
        method: "POST", body: translations,
        prefer: "return=representation,resolution=merge-duplicates",
      });
    }
    banner("সংরক্ষিত হয়েছে / Saved.", "ok");
    await loadAll();
  }
  $("form-doc").hidden = true;
  renderDocs(); fillDocSelects();
}
async function deleteDoc() {
  const id = $("doc-id").value;
  if (!id) return;
  if (!window.confirm("মুছে ফেলবেন? / Delete this documentary?")) return;
  if (state.demo || !isLive()) {
    state.docs = state.docs.filter((d) => d.id !== id);
    banner("ডেমো মোডে মোছা হয়েছে / Deleted in demo only.", "ok");
  } else {
    await api(rest("documentaries", "id=eq." + encodeURIComponent(id)), { method: "DELETE" });
    banner("মোছা হয়েছে / Deleted.", "ok");
    await loadAll();
  }
  $("form-doc").hidden = true;
  renderDocs(); fillDocSelects();
}

/* ---------- publish queue ---------- */
function docTitle(id) {
  const d = state.docs.find((x) => x.id === id);
  return d ? d.title_bn : (id || "—");
}
function renderQueue() {
  const wrap = $("queue-list");
  clear(wrap);
  const counts = {};
  state.docs.forEach((d) => { counts[d.status] = (counts[d.status] || 0) + 1; });
  const summary = el("div", "card");
  summary.appendChild(el("p", null,
    "অবস্থা অনুযায়ী / By status: " +
    ["draft", "review", "approved", "scheduled", "published"].map(
      (s) => (STATUS_BN[s] || s) + " " + (counts[s] || 0)).join(" · ")));
  wrap.appendChild(summary);
  if (!state.jobs.length) wrap.appendChild(el("p", "note", "কোনো publish job নেই / No publish jobs."));
  state.jobs.forEach((j) => {
    const card = el("div", "card");
    const head = el("p");
    head.appendChild(el("strong", null, j.action + " — "));
    head.appendChild(statusBadge(j.status));
    card.appendChild(head);
    card.appendChild(el("p", "meta",
      "প্রামাণ্যচিত্র / Documentary: " + docTitle(j.documentary_id) +
      " · চেষ্টা / Attempt " + j.attempt + "/" + j.max_attempts +
      " · " + (j.requested_at || "")));
    if (j.error_message) card.appendChild(el("p", "meta", "ত্রুটি / Error: " + j.error_message));
    wrap.appendChild(card);
  });
}

/* ---------- sources & evidence ---------- */
function fillDocSelects() {
  ["sources-doc", "corr-doc"].forEach((id) => {
    const sel = $(id);
    const keep = sel.value;
    clear(sel);
    state.docs.forEach((d) => {
      const opt = el("option", null, d.title_bn || d.slug);
      opt.value = d.id;
      sel.appendChild(opt);
    });
    if (keep) sel.value = keep;
  });
}
async function loadSources(docId) {
  if (!isLive() || !docId) { state.sources = []; return; }
  state.sources = (await api(rest("sources",
    "select=id,title,publisher,url,source_type,reliability&documentary_id=eq." +
    encodeURIComponent(docId) + "&order=sort_order.asc"))) || [];
}
async function renderSources() {
  const docId = $("sources-doc").value;
  try { await loadSources(docId); } catch (e) { banner("তথ্যসূত্র লোড ব্যর্থ / " + e.message, "error"); }
  const body = $("sources-body");
  clear(body);
  if (!state.sources.length) {
    const tr = el("tr");
    const td = el("td", null, state.demo
      ? "ডেমো মোডে তথ্যসূত্রের তালিকা নেই (সংখ্যা প্রামাণ্যচিত্র তালিকায়) / Demo: source list not loaded."
      : "কোনো তথ্যসূত্র নেই / No sources yet.");
    td.colSpan = 5; tr.appendChild(td); body.appendChild(tr); return;
  }
  state.sources.forEach((s) => {
    const tr = el("tr");
    tr.appendChild(el("td", null, s.title));
    tr.appendChild(el("td", null, s.publisher || "—"));
    tr.appendChild(el("td", null, s.source_type || "—"));
    tr.appendChild(el("td", null, s.reliability || "unassessed"));
    const tdUrl = el("td");
    if (s.url && /^https:\/\//.test(s.url)) {
      const a = el("a", null, s.url);
      a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
      tdUrl.appendChild(a);
    } else tdUrl.textContent = "—";
    tr.appendChild(tdUrl);
    body.appendChild(tr);
  });
}
async function addSource(event) {
  event.preventDefault();
  const docId = $("sources-doc").value;
  const payload = {
    documentary_id: docId,
    title: $("src-title").value.trim(),
    publisher: $("src-publisher").value.trim() || null,
    url: $("src-url").value.trim() || null,
    source_type: $("src-type").value,
    reliability: $("src-reliability").value,
  };
  const evidencePath = $("src-evidence-path").value.trim();
  if (evidencePath && (/^\//.test(evidencePath) || evidencePath.includes("://") || evidencePath.includes(".."))) {
    banner("প্রমাণ পাথ ভুল / Evidence path must be a Storage path, not a URL.", "error");
    return;
  }
  if (state.demo || !isLive()) {
    banner("ডেমো মোড: তথ্যসূত্র সার্ভারে যায়নি / Demo: source not sent to server.", "ok");
    event.target.reset();
    return;
  }
  const created = await api(rest("sources"),
    { method: "POST", body: payload, prefer: "return=representation" });
  if (evidencePath && created && created[0]) {
    await api(rest("evidence"), {
      method: "POST",
      body: { documentary_id: docId, source_id: created[0].id,
        storage_bucket: "evidence-files", storage_path: evidencePath },
      prefer: "return=representation",
    });
  }
  banner("তথ্যসূত্র যোগ হয়েছে / Source added.", "ok");
  event.target.reset();
  renderSources();
}

/* ---------- homepage features ---------- */
function renderHomepage() {
  const list = $("home-list");
  clear(list);
  if (!state.homeOrder.length) {
    list.appendChild(el("li", null, "ফিচার্ড কিছু নেই / Nothing featured."));
    return;
  }
  state.homeOrder.forEach((id, idx) => {
    const li = el("li");
    li.appendChild(el("span", null, docTitle(id)));
    const row = el("div", "row");
    const up = el("button", "btn btn-sm", "↑ উপরে / Up"); up.type = "button"; up.disabled = idx === 0;
    const down = el("button", "btn btn-sm", "↓ নিচে / Down"); down.type = "button";
    down.disabled = idx === state.homeOrder.length - 1;
    const remove = el("button", "btn btn-sm btn-danger", "সরান / Remove"); remove.type = "button";
    up.addEventListener("click", () => { swapHome(idx, idx - 1); });
    down.addEventListener("click", () => { swapHome(idx, idx + 1); });
    remove.addEventListener("click", () => {
      state.homeOrder.splice(idx, 1);
      const d = state.docs.find((x) => x.id === id);
      if (d) d.featured = false;
      renderHomepage(); renderDocs();
    });
    row.append(up, down, remove);
    li.appendChild(row);
    list.appendChild(li);
  });
}
function swapHome(a, b) {
  const tmp = state.homeOrder[a];
  state.homeOrder[a] = state.homeOrder[b];
  state.homeOrder[b] = tmp;
  renderHomepage();
}
async function saveHomepage() {
  if (state.demo || !isLive()) {
    banner("ডেমো মোড: ক্রম সার্ভারে যায়নি / Demo: order not sent to server.", "ok");
    return;
  }
  const rows = state.homeOrder.map((id, i) =>
    ({ slot: "featured", documentary_id: id, sort_order: i, active: true }));
  await api(rest("homepage_features", "slot=eq.featured"), { method: "DELETE" });
  if (rows.length) {
    await api(rest("homepage_features"),
      { method: "POST", body: rows, prefer: "return=representation" });
  }
  await api(rest("publish_jobs"), {
    method: "POST",
    body: { action: "homepage_update",
      idempotency_key: "homepage-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10) },
    prefer: "return=representation",
  });
  banner("হোমপেজ ক্রম সংরক্ষিত, update job সারিতে / Saved; homepage_update queued.", "ok");
  await loadAll();
}

/* ---------- corrections ---------- */
function renderCorrections() {
  const wrap = $("corr-list");
  clear(wrap);
  if (!state.corrections.length) {
    wrap.appendChild(el("p", "note", state.demo
      ? "ডেমো মোডে সংশোধনী নেই / No corrections in demo."
      : "কোনো সংশোধনী নেই / No corrections."));
    return;
  }
  state.corrections.forEach((c) => {
    const card = el("div", "card");
    card.appendChild(el("p", null, c.note_bn || "—"));
    if (c.note_en) card.appendChild(el("p", "meta", c.note_en));
    card.appendChild(el("p", "meta",
      docTitle(c.documentary_id) + " · " + (c.corrected_on || c.created_at || "")));
    wrap.appendChild(card);
  });
}
async function addCorrection(event) {
  event.preventDefault();
  const payload = {
    documentary_id: $("corr-doc").value,
    note_bn: $("corr-bn").value.trim(),
    note_en: $("corr-en").value.trim() || null,
    corrected_on: $("corr-date").value || undefined,
  };
  if (state.demo || !isLive()) {
    state.corrections.unshift(Object.assign({ created_at: new Date().toISOString() }, payload));
    banner("ডেমো মোডে সংশোধনী যোগ হয়েছে / Correction added in demo only.", "ok");
  } else {
    await api(rest("corrections"), { method: "POST", body: payload, prefer: "return=representation" });
    banner("সংশোধনী সংরক্ষিত / Correction saved.", "ok");
    await loadAll();
  }
  event.target.reset();
  renderCorrections();
}

/* ---------- activity log ---------- */
function renderActivity() {
  const body = $("activity-body");
  clear(body);
  if (!state.activity.length) {
    const tr = el("tr"); const td = el("td", null, "লগ নেই / No log entries.");
    td.colSpan = 4; tr.appendChild(td); body.appendChild(tr); return;
  }
  state.activity.forEach((a) => {
    const tr = el("tr");
    tr.appendChild(el("td", null, a.created_at || ""));
    tr.appendChild(el("td", null, a.action || ""));
    tr.appendChild(el("td", null, (a.entity || "") + " " + (a.entity_id || "")));
    tr.appendChild(el("td", null,
      typeof a.detail === "string" ? a.detail : JSON.stringify(a.detail || {})));
    body.appendChild(tr);
  });
}

/* ---------- retry approval (owner + aal2, RLS-enforced) ---------- */
function renderRetryJobs() {
  const sel = $("retry-job");
  clear(sel);
  const failed = state.jobs.filter((j) => j.status === "failed");
  if (!failed.length) {
    const opt = el("option", null, "ব্যর্থ job নেই / No failed jobs");
    opt.value = "";
    sel.appendChild(opt);
    $("btn-retry-create").disabled = true;
    return;
  }
  $("btn-retry-create").disabled = false;
  failed.forEach((j) => {
    const opt = el("option", null,
      j.action + " · " + docTitle(j.documentary_id) + " · " + j.id);
    opt.value = j.id;
    sel.appendChild(opt);
  });
}
async function createRetryApproval(event) {
  event.preventDefault();
  const jobId = $("retry-job").value;
  const minutes = Number($("retry-minutes").value);
  const reason = $("retry-reason").value.trim();
  if (!jobId || !reason || !(minutes >= 5 && minutes <= 1440)) {
    banner("Job, কারণ ও সঠিক মেয়াদ আবশ্যক / Job, reason and valid expiry required.", "error");
    return;
  }
  if (!state.demo && isLive() && state.session.aal !== "aal2") {
    banner("aal2 সেশন লাগবে — TOTP যাচাই করে আবার লগ ইন করুন। RLS-ও সার্ভারে আটকাবে। / aal2 session required; RLS will also refuse server-side.", "error");
    return;
  }
  const expiresAt = new Date(Date.now() + minutes * 60000).toISOString();
  const wrap = $("retry-result");
  clear(wrap);
  if (state.demo || !isLive()) {
    const card = el("div", "card");
    card.appendChild(el("p", null, "ডেমো: অনুমোদন তৈরি হয়নি (সার্ভারে যায়নি) / Demo: no approval created."));
    card.appendChild(el("p", "meta", "Job: " + jobId + " · মেয়াদ / Expires: " + expiresAt));
    wrap.appendChild(card);
    return;
  }
  /* RLS checks is_owner_aal2() and approved_by = auth.uid() server-side;
     approval_aal must be 'aal2' (schema check). Reason is UI-only: the
     retry_approvals table has no reason column, so it is not sent. */
  void reason;
  const created = await api(rest("retry_approvals"), {
    method: "POST",
    body: { job_id: jobId, approved_by: state.session.user.id,
      approval_aal: "aal2", expires_at: expiresAt },
    prefer: "return=representation",
  });
  const card = el("div", "card");
  card.appendChild(el("p", null, "রিট্রাই অনুমোদন তৈরি হয়েছে / Retry approval created."));
  card.appendChild(el("p", "meta",
    "ID: " + (created && created[0] ? created[0].id : "—") + " · মেয়াদ / Expires: " + expiresAt +
    " · একবারই ব্যবহারযোগ্য / Single-use"));
  wrap.appendChild(card);
  banner("অনুমোদন তৈরি হয়েছে / Approval created.", "ok");
}

/* ---------- wiring ---------- */
function guard(fn) {
  return (event) => {
    Promise.resolve(fn(event)).catch((e) => banner("ত্রুটি / Error: " + e.message, "error"));
  };
}

document.addEventListener("DOMContentLoaded", () => {
  /* config screen */
  $("btn-config").addEventListener("click", () => {
    const cfg = state.config;
    $("cfg-url").value = cfg ? cfg.url : "";
    $("cfg-key").value = cfg ? cfg.anonKey : "";
    $("view-config").hidden = false;
    $("cfg-url").focus();
  });
  $("btn-config-close").addEventListener("click", () => { $("view-config").hidden = true; });
  $("form-config").addEventListener("submit", (event) => {
    event.preventDefault();
    const url = $("cfg-url").value.trim().replace(/\/+$/, "");
    const anonKey = $("cfg-key").value.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || anonKey.length <= 20) {
      banner("সঠিক SUPABASE_URL (https://xxxx.supabase.co) ও ANON_KEY দিন / Enter a valid URL and anon key.", "error");
      return;
    }
    state.config = { url, anonKey };
    saveConfig(state.config);
    $("view-config").hidden = true;
    updateModeBadge();
    banner("সংযোগ সংরক্ষিত। এবার লগ ইন করুন। / Connection saved. Now sign in.", "ok");
  });
  $("btn-config-clear").addEventListener("click", () => {
    clearConfig(); clearSession();
    state.config = null; state.session = null; state.demo = true;
    $("view-config").hidden = true;
    guard(async () => { await loadAll(); showApp(); })();
    banner("ডেমো মোড / Demo mode.", "ok");
  });

  /* login + TOTP */
  $("form-login").addEventListener("submit", guard(async (event) => {
    event.preventDefault();
    if (!state.config) {
      banner("আগে সংযোগ সেটিংসে SUPABASE_URL/ANON_KEY দিন, অথবা ডেমো মোড দেখুন। / Set connection first, or use demo.", "error");
      $("view-config").hidden = false;
      return;
    }
    const btn = $("btn-login");
    btn.disabled = true;
    try {
      await signIn($("login-email").value.trim(), $("login-password").value);
      $("login-password").value = "";
      let factors = [];
      try { factors = await listTotpFactors(); } catch (e) { factors = []; }
      if (factors.length) {
        state.pendingTotp = { factorId: factors[0].id };
        $("form-login").hidden = true;
        $("form-totp").hidden = false;
        $("totp-code").focus();
        banner("পাসওয়ার্ড ঠিক আছে। TOTP কোড দিন (aal2)। / Password OK. Enter TOTP for aal2.", "ok");
      } else {
        $("totp-note").textContent =
          "কোনো verified TOTP factor পাওয়া যায়নি — aal1 সেশনে চলবে; owner কাজ RLS আটকাবে। / No verified TOTP factor; continuing at aal1.";
        state.demo = false;
        await loadAll();
        showApp();
        banner("লগ ইন হয়েছে (aal1) / Signed in (aal1).", "ok");
      }
    } finally { btn.disabled = false; }
  }));
  $("form-totp").addEventListener("submit", guard(async (event) => {
    event.preventDefault();
    if (!state.pendingTotp) throw new Error("No pending TOTP challenge");
    await verifyTotp(state.pendingTotp.factorId, $("totp-code").value.trim());
    state.pendingTotp = null;
    $("totp-code").value = "";
    state.demo = false;
    await loadAll();
    showApp();
    banner("TOTP যাচাই হয়েছে — aal2 সেশন / TOTP verified, aal2 session.", "ok");
  }));
  $("btn-totp-skip").addEventListener("click", guard(async () => {
    state.pendingTotp = null;
    state.demo = false;
    await loadAll();
    showApp();
    banner("aal1 সেশনে চলছে; owner কাজে aal2 লাগবে / Continuing at aal1; owner actions need aal2.", "error");
  }));
  $("form-set-password").addEventListener("submit", guard(async (event) => {
    event.preventDefault();
    const pw = $("set-password").value;
    if (pw.length < 12) throw new Error("পাসওয়ার্ড কমপক্ষে ১২ অক্ষর / Password must be 12+ characters");
    if (pw !== $("set-password-confirm").value) throw new Error("দুই পাসওয়ার্ড মেলেনি / Passwords do not match");
    await updatePassword(pw);
    $("set-password").value = ""; $("set-password-confirm").value = "";
    $("form-set-password").hidden = true;
    banner("পাসওয়ার্ড বসানো হয়েছে / Password set.", "ok");
    await offerEnrollOrApp();
  }));
  $("btn-enroll-start").addEventListener("click", guard(async () => {
    const data = await enrollTotp();
    state.pendingTotp = { factorId: data.id };
    if (data.totp && data.totp.qr_code) { $("enroll-qr").src = data.totp.qr_code; $("enroll-qr").hidden = false; }
    if (data.totp && data.totp.secret) $("enroll-secret").textContent = "Secret (QR না হলে app-এ বসান): " + data.totp.secret;
    $("btn-enroll-start").hidden = true; $("enroll-code").focus();
  }));
  $("form-enroll").addEventListener("submit", guard(async (event) => {
    event.preventDefault();
    if (!state.pendingTotp) throw new Error("আগে QR তৈরি করুন / Generate QR first");
    await verifyTotp(state.pendingTotp.factorId, $("enroll-code").value.trim());
    state.pendingTotp = null; $("enroll-code").value = "";
    $("view-enroll").hidden = true; state.demo = false;
    await loadAll(); showApp();
    banner("TOTP চালু হয়েছে — aal2 সেশন / TOTP enrolled, aal2 session.", "ok");
  }));
  $("btn-demo").addEventListener("click", guard(async () => {
    state.demo = true;
    await loadAll();
    showApp();
    banner("ডেমো মোড — ডেটা শুধু এই পেজে / Demo mode, data stays on this page.", "ok");
  }));
  $("btn-logout").addEventListener("click", () => { signOut(); });

  /* tabs */
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  /* documentaries */
  $("filter-status").addEventListener("change", renderDocs);
  $("btn-doc-new").addEventListener("click", () => openDocForm(null));
  $("btn-doc-refresh").addEventListener("click", guard(async () => {
    await loadAll(); banner("রিফ্রেশ হয়েছে / Refreshed.", "ok");
  }));
  $("form-doc").addEventListener("submit", guard(async (event) => {
    event.preventDefault(); await saveDoc(null);
  }));
  $("btn-doc-review").addEventListener("click", guard(async () => { await saveDoc("review"); }));
  $("btn-doc-approve").addEventListener("click", guard(async () => {
    if (isLive() && state.session.aal !== "aal2") {
      banner("Owner অনুমোদনে aal2 লাগবে / Owner approval needs aal2.", "error"); return;
    }
    await saveDoc("approved");
  }));
  $("btn-doc-delete").addEventListener("click", guard(deleteDoc));
  $("btn-doc-cancel").addEventListener("click", () => { $("form-doc").hidden = true; });

  /* queue / sources / homepage / corrections / activity / retry */
  $("btn-queue-refresh").addEventListener("click", guard(async () => {
    await loadAll(); renderQueue();
  }));
  $("sources-doc").addEventListener("change", () => { renderSources(); });
  $("form-source").addEventListener("submit", guard(addSource));
  $("btn-home-save").addEventListener("click", guard(saveHomepage));
  $("form-correction").addEventListener("submit", guard(addCorrection));
  $("btn-activity-refresh").addEventListener("click", guard(async () => {
    await loadAll(); renderActivity();
  }));
  $("form-retry").addEventListener("submit", guard(createRetryApproval));

  /* email link (recovery/invite) handling */
  const authHash = parseAuthHash();
  if (authHash) {
    history.replaceState(null, "", location.pathname + location.search);
    if (!state.config) {
      showLogin(); $("view-config").hidden = false;
      banner("সংযোগ সেটিংসে anon key বসান, তারপর email link আবার খুলুন / Set anon key in Connection, then reopen the email link.", "error");
    } else {
      state.session = { access_token: authHash.access_token, refresh_token: authHash.refresh_token,
        expires_at: authHash.expires_at, user: null, aal: "aal1" };
      saveSession(state.session); state.demo = false;
      showLogin(); $("form-login").hidden = true; $("form-set-password").hidden = false;
      $("set-password").focus();
      banner("নতুন পাসওয়ার্ড বসান / Set your new password.", "ok");
    }
  } else if (state.config && state.session) {
    state.demo = false;
    loadAll().then(showApp).catch(() => { clearSession(); state.session = null; showLogin(); });
  } else {
    showLogin();
  }
});
