// Side Quests — web version. Same Supabase backend as the native app.
const { createClient } = window.supabase; // bundled in /vendor

// Public by design: the database's row-level security rules protect the data.
const SUPABASE_URL = "https://ficuywzpvzttgekafrcg.supabase.co";
const SUPABASE_KEY = "sb_publishable_XNZDOUdsLQC6C_Rd1u0NxQ_kVlep0VA";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const CATS = { coffee: "☕", food: "🍴", shop: "🛍️", shirt: "👕", home: "🏠", car: "🚗", gift: "🎁", heart: "💗" };
const PRESETS = [
  ["Bring me coffee", "coffee", 2, "Iced, please"], ["Pick up dry cleaning", "shirt", 3, ""], ["Grab dinner", "food", 2, ""],
  ["Build furniture", "home", 5, ""], ["Snack run", "shop", 1, ""], ["Car wash", "car", 3, ""], ["Surprise me", "gift", 4, ""],
];
const RANKS = [[0, "Rookie"], [5, "Reliable"], [15, "Errand runner"], [30, "Certified keeper"], [60, "Living legend"]];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rankFor = (h) => [...RANKS].reverse().find(([n]) => h >= n)[1];
const fmt = (t) => (t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");

let session = null, me = null, partner = null, missions = [], channel = null;
let map = null, markers = new Map(), meMarker = null, here = null, centered = false, selId = null;
let fullId = null; // mission whose full text is showing
let logTab = "todo", newAt = null, nCat = "heart", nRew = 2;

// ---------- small UI helpers ----------
function show(view) {
  for (const v of ["vAuth", "vPair", "vMain"]) $(v).hidden = v !== view;
  $("boot").hidden = true;
  if (view === "vMain") initMap();
}
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}
function confirmBox(title, text, okLabel) {
  return new Promise((res) => {
    $("dTitle").textContent = title; $("dText").textContent = text; $("dYes").textContent = okLabel; $("dlg").hidden = false;
    const done = (v) => { $("dlg").hidden = true; $("dYes").onclick = $("dNo").onclick = null; res(v); };
    $("dYes").onclick = () => done(true); $("dNo").onclick = () => done(false);
  });
}
const openSheet = (id) => ($(id).hidden = false);
const closeSheets = () => document.querySelectorAll(".sheet").forEach((s) => (s.hidden = true));
document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeSheets));
document.querySelectorAll(".sheet").forEach((s) => s.addEventListener("click", (e) => { if (e.target === s) closeSheets(); }));
document.querySelectorAll("[data-signout]").forEach((b) => b.addEventListener("click", () => sb.auth.signOut()));

// ---------- auth ----------
let mode = "up";
function setMode(m) {
  mode = m;
  $("lName").hidden = m !== "up";
  $("aGo").textContent = m === "up" ? "Create account" : "Sign in";
  $("aSwitch").textContent = m === "up" ? "Already have an account? Sign in" : "New here? Create an account";
  $("aPw").autocomplete = m === "up" ? "new-password" : "current-password";
  $("aErr").textContent = "";
}
$("aSwitch").onclick = () => setMode(mode === "up" ? "in" : "up");
$("fAuth").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("aEmail").value.trim(), pw = $("aPw").value, name = $("aName").value.trim();
  if (mode === "up" && !name) return ($("aErr").textContent = "What should your partner see as your name?");
  $("aGo").disabled = true; $("aErr").textContent = "";
  const { data, error } = mode === "up"
    ? await sb.auth.signUp({ email, password: pw, options: { data: { display_name: name } } })
    : await sb.auth.signInWithPassword({ email, password: pw });
  $("aGo").disabled = false;
  if (error) return ($("aErr").textContent = error.message);
  if (mode === "up" && !data.session) $("aErr").textContent = "Check your email to confirm your account, then sign in.";
});

// ---------- data ----------
async function load() {
  if (!session) { me = partner = null; missions = []; return route(); }
  const { data: profiles, error } = await sb.from("profiles").select("*");
  if (error) { console.error(error); toast("Server error: " + (error.message || error.code || "unknown")); return; }
  me = profiles.find((p) => p.id === session.user.id) || null;
  partner = profiles.find((p) => p.id === me?.partner_id) || null;
  const { data: ms, error: mErr } = await sb.from("missions").select("*").order("created_at", { ascending: false }).limit(300);
  if (mErr) toast("Server error: " + (mErr.message || mErr.code));
  missions = ms || [];
  if (!me) { toast("Your profile is missing. Sign out and create the account again."); }
  route();
}
function subscribe() {
  if (channel) sb.removeChannel(channel);
  if (!session) return;
  const uid = session.user.id;
  channel = sb.channel("me-" + uid)
    .on("postgres_changes", { event: "*", schema: "public", table: "missions", filter: "to_id=eq." + uid }, load)
    .on("postgres_changes", { event: "*", schema: "public", table: "missions", filter: "from_id=eq." + uid }, load)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: "id=eq." + uid }, load)
    .subscribe();
}
const notify = (id) => sb.functions.invoke("notify", { body: { mission_id: id } }).catch(() => {});
async function setStatus(m, status) {
  const { data, error } = await sb.from("missions").update({ status }).eq("id", m.id).select().single();
  if (error) return toast(error.message);
  missions = missions.map((x) => (x.id === m.id ? data : x));
  if (status !== "open") notify(m.id); // "Drop it" would read as a new mission, so stay quiet
  if (status === "done") celebrate(data);
  render();
}
const hearts = () => missions.filter((m) => m.to_id === session?.user.id && m.status === "done").reduce((a, m) => a + m.reward, 0);

function route() {
  if (!session) { setMode(mode); return show("vAuth"); }
  if (!me) return;
  if (!me.partner_id) { renderPair(); return show("vPair"); }
  show("vMain"); render();
}

// ---------- pairing ----------
function renderPair() { $("myCode").textContent = me.invite_code; }
$("myCode").onclick = async () => {
  try { await navigator.clipboard.writeText(me.invite_code); $("copied").textContent = "Copied"; } catch { $("copied").textContent = "Long-press the code to copy"; }
};
$("shareCode").onclick = async () => {
  const text = "Add me on Side Quests so we can send each other missions 💗 My code: " + me.invite_code + "  " + location.origin;
  if (navigator.share) { try { await navigator.share({ text }); } catch {} }
  else { try { await navigator.clipboard.writeText(text); toast("Invite copied"); } catch {} }
};
$("pCode").addEventListener("input", (e) => (e.target.value = e.target.value.toUpperCase()));
$("fPair").addEventListener("submit", async (e) => {
  e.preventDefault(); $("pErr").textContent = "";
  const { error } = await sb.rpc("pair_with", { code: $("pCode").value });
  if (error) return ($("pErr").textContent = error.message);
  load();
});

// ---------- map ----------
function initMap() {
  if (map) return;
  map = L.map("map", { zoomControl: false, attributionControl: true }).setView([35.99, -79.0], 11);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  map.on("contextmenu", (e) => openNew(e.latlng.lat, e.latlng.lng)); // long-press on phones
  map.on("click", () => { if (selId || selGroup) { selId = null; selGroup = null; fullId = null; render(); } });
  startLocation();
}
function startLocation() {
  if (!("geolocation" in navigator)) return banner("This browser can't share location. You can still long-press the map.");
  navigator.geolocation.watchPosition((p) => {
    here = { lat: p.coords.latitude, lng: p.coords.longitude };
    const ll = [here.lat, here.lng];
    if (!meMarker) meMarker = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="me-dot"></div>', iconSize: [18, 18] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
    else meMarker.setLatLng(ll);
    if (!centered) { centered = true; map.setView(ll, 15); }
    if ($("banner").dataset.kind === "loc") $("banner").hidden = true;
  }, (err) => {
    if (err.code === 1) banner("Location is blocked. On iPhone: Settings → Privacy → Location Services → Safari Websites → While Using.", "loc");
  }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
}
$("banner").onclick = () => { $("banner").hidden = true; $("banner").dataset.kind = "dismissed"; };
function banner(text, kind) { const b = $("banner"); b.textContent = text; b.dataset.kind = kind || ""; b.hidden = false; }
$("locBtn").onclick = () => here ? map.setView([here.lat, here.lng], 16) : toast("Still finding you…");
$("addHere").onclick = () => here ? openNew(here.lat, here.lng) : openNew(map.getCenter().lat, map.getCenter().lng);

// Missions within ~30 m of each other share one pin.
let groups = [], selGroup = null;
function groupMissions(live) {
  const out = [];
  for (const m of live) {
    const g = out.find((g) => Math.abs(g.lat - m.lat) < 0.0003 && Math.abs(g.lng - m.lng) < 0.0003 * 1.25);
    if (g) g.items.push(m); else out.push({ key: m.id, lat: m.lat, lng: m.lng, items: [m] });
  }
  return out;
}
function drawPins() {
  const uid = session.user.id;
  const live = missions.filter((m) => m.status === "open" || m.status === "active");
  groups = groupMissions(live);
  if (selGroup && !groups.some((g) => g.key === selGroup && g.items.length > 1)) selGroup = null;
  for (const mk of markers.values()) mk.remove();
  markers.clear();
  for (const g of groups) {
    const one = g.items.length === 1, m = g.items[0];
    const sel = g.key === selGroup || g.items.some((x) => x.id === selId);
    const mineAll = g.items.every((x) => x.from_id === uid);
    const cls = "pin" + (mineAll ? " mine" : "") + (sel ? " sel" : "") + (one ? "" : " stack");
    const badge = one ? "<i>" + m.reward + "</i>" : '<i class="cnt">' + g.items.length + "</i>";
    const icon = L.divIcon({ className: "", html: '<div class="' + cls + '">' + (CATS[m.category] || "💗") + badge + "</div>", iconSize: [42, 42], iconAnchor: [21, 21] });
    const mk = L.marker([g.lat, g.lng], { icon, zIndexOffset: sel ? 500 : 0 }).addTo(map);
    mk.on("click", (e) => {
      L.DomEvent.stop(e); fullId = null;
      if (one) { selId = m.id; selGroup = null; } else { selGroup = g.key; selId = null; }
      render();
    });
    markers.set(g.key, mk);
  }
}

function drawGroupList(g) {
  const uid = session.user.id;
  const place = g.items.find((x) => x.place)?.place;
  $("card").innerHTML = '<div class="card"><div class="mh"><div class="mt">' + g.items.length + " missions here</div>" +
    '<button class="cx" data-a="close" aria-label="Close">✕</button></div>' +
    (place ? '<div class="place" style="border:0;margin:2px 0 0;padding:0">📍 ' + esc(place) + "</div>" : "") +
    '<div class="glist">' + g.items.map((m) =>
      '<button class="gitem" data-pick="' + esc(m.id) + '"><span>' + (CATS[m.category] || "💗") + "</span><span><b>" + esc(m.title) + "</b><small>" +
      (m.from_id === uid ? "for " + esc(partner?.display_name || "them") : "for you") + (m.status === "active" ? " · in progress" : "") +
      '</small></span><em>+' + m.reward + " ♥</em></button>").join("") + "</div></div>";
}

// ---------- mission card ----------
function drawCard() {
  const m = missions.find((x) => x.id === selId && (x.status === "open" || x.status === "active"));
  const grp = !m && selGroup ? groups.find((g) => g.key === selGroup) : null;
  $("hintrow").hidden = !!(m || grp);
  if (grp) return drawGroupList(grp);
  if (!m) { $("card").innerHTML = ""; return; }
  const inGroup = groups.find((g) => g.items.length > 1 && g.items.some((x) => x.id === m.id));
  const uid = session.user.id, mine = m.from_id === uid;
  const giver = mine ? me.display_name : (partner?.display_name || "Your partner");
  const fresh = m.status === "open" && Date.now() - new Date(m.created_at).getTime() < 864e5;
  const acts = [];
  if (!mine && m.status === "open") acts.push(["accept", "Accept"], ["pass", "Pass", "ghost"]);
  if (!mine && m.status === "active") acts.push(["done", "Mission complete"], ["drop", "Drop it", "ghost"]);
  if (mine && m.status === "open") acts.push(["cancel", "Cancel mission", "ghost"]);
  $("card").innerHTML =
    '<div class="card' + (fullId === m.id ? " full" : "") + '">' +
    (inGroup ? '<button class="back" data-a="back">‹ All ' + inGroup.items.length + " missions here</button>" : "") +
    (m.status === "active" ? '<span class="tag">IN PROGRESS</span>' : fresh ? '<span class="tag">NEW QUEST</span>' : "") +
    '<div class="mh"><div class="badge">' + esc((giver[0] || "?").toUpperCase()) + '</div><div class="mt">' + (CATS[m.category] || "💗") + " " + esc(m.title) + "</div><button class=\"cx\" data-a=\"close\" aria-label=\"Close\">✕</button></div>" +
    '<p class="ap"><b>+' + "♥".repeat(m.reward) + "</b> " + (mine ? "Sent to " + esc(partner?.display_name || "your partner") : esc(giver) + " will appreciate this") + "</p>" +
    (m.note ? '<p class="note">' + esc(m.note) + '</p><button class="more" data-a="more" hidden></button>' : "") +
    (m.place ? '<div class="place">📍 ' + esc(m.place) + "</div>" : "") +
    '<div class="acts">' + acts.map((a) => '<button class="btn ' + (a[2] || "") + '" data-a="' + a[0] + '">' + a[1] + "</button>").join("") + "</div></div>";
  const note = $("card").querySelector(".note"), more = $("card").querySelector(".more");
  const place = $("card").querySelector(".place");
  const cut = (el) => el && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
  if (more && (fullId === m.id || cut(note) || cut(place))) {
    more.hidden = false;
    more.textContent = fullId === m.id ? "Show less" : "Read more";
  }
}
$("card").addEventListener("click", async (e) => {
  const pick = e.target.closest("[data-pick]");
  if (pick) { selId = pick.dataset.pick; selGroup = null; fullId = null; return render(); }
  if (e.target.closest(".note, .place") && selId) { fullId = fullId === selId ? null : selId; return render(); }
  const b = e.target.closest("[data-a]"); if (!b) return;
  const m = missions.find((x) => x.id === selId); if (!m) return;
  const a = b.dataset.a;
  if (a === "close") { selId = null; selGroup = null; fullId = null; return render(); }
  if (a === "back") { const g = groups.find((g) => g.items.some((x) => x.id === selId)); selGroup = g ? g.key : null; selId = null; fullId = null; return render(); }
  if (a === "more") { fullId = fullId === m.id ? null : m.id; return render(); }
  b.disabled = true;
  if (a === "accept") await setStatus(m, "active");
  if (a === "pass") { await setStatus(m, "declined"); selId = null; }
  if (a === "done") { selId = null; await setStatus(m, "done"); }
  if (a === "drop") await setStatus(m, "open");
  if (a === "cancel") {
    if (await confirmBox("Cancel this mission?", m.title, "Cancel it")) {
      const { error } = await sb.from("missions").delete().eq("id", m.id);
      if (error) toast(error.message); else { missions = missions.filter((x) => x.id !== m.id); selId = null; }
    }
  }
  render();
});
function celebrate(m) {
  $("winTxt").textContent = "+" + "♥".repeat(m.reward) + "  " + (partner?.display_name || "") + " appreciated this";
  $("win").hidden = false;
  try { navigator.vibrate?.(80); } catch {}
  setTimeout(() => ($("win").hidden = true), 2600);
}
$("win").onclick = () => ($("win").hidden = true);

// ---------- new mission ----------
function drawComposer() {
  $("cats").innerHTML = Object.entries(CATS).map(([k, g]) => '<button type="button" data-c="' + k + '" aria-label="' + k + '" aria-pressed="' + (k === nCat) + '">' + g + "</button>").join("");
  $("rew").innerHTML = [1, 2, 3, 4, 5].map((i) => '<button type="button" data-r="' + i + '" class="' + (i <= nRew ? "on" : "") + '" aria-label="' + i + ' hearts">♥</button>').join("");
}
$("presets").innerHTML = PRESETS.map((p, i) => '<button type="button" data-p="' + i + '">' + CATS[p[1]] + " " + esc(p[0]) + "</button>").join("");
$("presets").onclick = (e) => { const b = e.target.closest("[data-p]"); if (!b) return; const p = PRESETS[b.dataset.p]; $("nTitle").value = p[0]; nCat = p[1]; nRew = p[2]; if (p[3]) $("nNote").value = p[3]; drawComposer(); };
$("cats").onclick = (e) => { const b = e.target.closest("[data-c]"); if (b) { nCat = b.dataset.c; drawComposer(); } };
$("rew").onclick = (e) => { const b = e.target.closest("[data-r]"); if (b) { nRew = +b.dataset.r; drawComposer(); } };

let placeOk = true; // true when nPlace matches the pin's coordinates
const shortAddr = (d) => {
  const a = d.address || {};
  const street = [a.house_number, a.road].filter(Boolean).join(" ");
  const town = a.city || a.town || a.village || a.suburb || "";
  const nm = d.name && d.name !== street ? d.name : "";
  return [nm, street, town].filter(Boolean).join(", ") || d.display_name || "";
};
function setPin(lat, lng, label) {
  newAt = { lat, lng }; placeOk = true;
  if (label != null) $("nPlace").value = label;
  $("nPinAt").innerHTML = "📍 Pin goes to: <b>" + esc($("nPlace").value || "the spot you picked") + "</b>";
}
async function searchPlaces(q, limit) {
  const c = here || newAt || map.getCenter();
  const lat = c.lat, lng = c.lng;
  const vb = [lng - 0.4, lat + 0.4, lng + 0.4, lat - 0.4].join(",");
  const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=" + limit + "&viewbox=" + vb + "&q=" + encodeURIComponent(q),
    { headers: { "Accept-Language": navigator.language || "en" } });
  return r.ok ? r.json() : [];
}
function openNew(lat, lng) {
  $("fNew").reset(); nCat = "heart"; nRew = 2; $("nErr").textContent = ""; $("nResults").innerHTML = "";
  $("nFor").textContent = "For " + (partner?.display_name || "your partner");
  setPin(lat, lng, "");
  drawComposer(); openSheet("sNew");
  // Suggest a readable name for the spot that was pressed.
  fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=" + lat + "&lon=" + lng, { headers: { "Accept-Language": navigator.language || "en" } })
    .then((r) => r.json()).then((d) => {
      if (!$("nPlace").value && newAt.lat === lat && newAt.lng === lng) setPin(lat, lng, shortAddr(d));
    }).catch(() => {});
}
$("nPlace").addEventListener("input", () => {
  placeOk = false; $("nResults").innerHTML = "";
  $("nPinAt").textContent = $("nPlace").value.trim() ? "Tap Find to put the pin at this address." : "";
});
$("nFind").onclick = async () => {
  const q = $("nPlace").value.trim(); if (!q) return;
  $("nFind").disabled = true; $("nResults").innerHTML = '<p class="pinat">Searching…</p>';
  try {
    const list = await searchPlaces(q, 5);
    $("nResults").innerHTML = list.length
      ? list.map((d, i) => '<button type="button" data-i="' + i + '">' + esc(shortAddr(d)) + '<br><span class="ls">' + esc(d.display_name) + "</span></button>").join("")
      : '<p class="pinat">No matches. Try adding the city, like "1413 Long St, Burlington".</p>';
    $("nResults").onclick = (e) => {
      const b = e.target.closest("[data-i]"); if (!b) return;
      const d = list[b.dataset.i];
      setPin(+d.lat, +d.lon, shortAddr(d)); $("nResults").innerHTML = "";
    };
  } catch { $("nResults").innerHTML = '<p class="pinat">Search failed. Check your connection.</p>'; }
  $("nFind").disabled = false;
};
$("fNew").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("nTitle").value.trim();
  if (!title) return ($("nErr").textContent = "Give the mission a name.");
  $("nGo").disabled = true;
  const typed = $("nPlace").value.trim();
  if (typed && !placeOk) {
    try {
      const [d] = await searchPlaces(typed, 1);
      if (!d) { $("nGo").disabled = false; return ($("nErr").textContent = "Couldn't find that address. Tap Find to pick a match, or add the city."); }
      setPin(+d.lat, +d.lon, typed);
    } catch { $("nGo").disabled = false; return ($("nErr").textContent = "Couldn't look up that address. Check your connection."); }
  }
  const row = { from_id: session.user.id, to_id: me.partner_id, title, note: $("nNote").value.trim() || null, place: $("nPlace").value.trim() || null, category: nCat, reward: nRew, lat: newAt.lat, lng: newAt.lng };
  const { data, error } = await sb.from("missions").insert(row).select().single();
  $("nGo").disabled = false;
  if (error) return ($("nErr").textContent = error.message);
  missions = [data, ...missions]; notify(data.id); closeSheets(); selId = null;
  map.setView([data.lat, data.lng], Math.max(map.getZoom(), 15));
  toast("Mission sent to " + (partner?.display_name || "your partner")); render();
});

// ---------- quest log ----------
$("openLog").onclick = () => { renderLog(); openSheet("sLog"); };
function renderLog() {
  const uid = session.user.id;
  const lists = {
    todo: missions.filter((m) => m.to_id === uid && (m.status === "open" || m.status === "active")),
    sent: missions.filter((m) => m.from_id === uid && (m.status === "open" || m.status === "active")),
    done: missions.filter((m) => m.status === "done"),
  };
  $("tabs").innerHTML = [["todo", "For me"], ["sent", "Sent"], ["done", "Done"]].map(([k, l]) => '<button data-t="' + k + '" aria-pressed="' + (logTab === k) + '">' + l + " · " + lists[k].length + "</button>").join("");
  const rows = lists[logTab];
  $("rows").innerHTML = rows.length ? rows.map((m) => {
    const who = m.to_id === uid ? "for you" : "for " + (partner?.display_name || "them");
    const when = m.status === "done" ? "passed " + fmt(m.done_at) : m.status === "active" ? "in progress" : "posted " + fmt(m.created_at);
    return '<button class="lrow" data-id="' + esc(m.id) + '"><span class="ico">' + (CATS[m.category] || "💗") + '</span><span><div class="lt">' + esc(m.title) + '</div><div class="ls">' + esc(m.place ? m.place + " · " : "") + esc(who) + " · " + when + '</div></span><span class="lr">+' + m.reward + " ♥</span></button>";
  }).join("") : '<p class="empty">' + (logTab === "todo" ? "No missions right now. Enjoy the peace while it lasts." : logTab === "sent" ? "Long-press the map to send one." : "No missions passed yet.") + "</p>";
}
$("tabs").onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) { logTab = b.dataset.t; renderLog(); } };
$("rows").onclick = (e) => {
  const b = e.target.closest("[data-id]"); if (!b) return;
  const m = missions.find((x) => x.id === b.dataset.id); if (!m) return;
  closeSheets();
  if (m.status === "open" || m.status === "active") { selId = m.id; map.setView([m.lat, m.lng], Math.max(map.getZoom(), 15)); render(); }
};

// ---------- settings ----------
$("openSet").onclick = () => { renderSettings(); openSheet("sSet"); };
function renderSettings() {
  const h = hearts();
  $("meBox").innerHTML = "<b>" + esc(me.display_name) + '</b><p><span class="pk">♥</span> ' + h + " · " + rankFor(h) + " · paired with " + esc(partner?.display_name || "—") + "</p>";
  $("sName").value = me.display_name;
  pushStatus();
}
$("fName").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("sName").value.trim(); if (!name) return;
  const { error } = await sb.from("profiles").update({ display_name: name }).eq("id", me.id);
  if (error) toast(error.message); else { toast("Saved"); load(); }
});
async function unpair(block) {
  const who = partner?.display_name || "your partner";
  const ok = await confirmBox(block ? "Unpair and block " + who + "?" : "Unpair from " + who + "?",
    block ? "Open missions are closed and they can't pair with you again." : "Open missions between you are closed. You can pair again with a new code.",
    block ? "Unpair & block" : "Unpair");
  if (!ok) return;
  const { error } = await sb.rpc("unpair", { block });
  if (error) toast(error.message); else { closeSheets(); load(); }
}
$("unpair").onclick = () => unpair(false);
$("unblock").onclick = () => unpair(true);
$("delAcct").onclick = async () => {
  if (!(await confirmBox("Delete your account?", "This permanently deletes your account and every mission you sent or received. It can't be undone.", "Delete forever"))) return;
  const { error } = await sb.functions.invoke("delete-account");
  if (error) return toast("Couldn't delete. Try again.");
  await sb.auth.signOut();
};

// ---------- push notifications ----------
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let swReg = null;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").then((r) => (swReg = r)).catch(() => {});

function pushStatus() {
  const btn = $("pushBtn"), st = $("pushState");
  btn.hidden = false; $("pushTest").hidden = true;
  if (isIOS && !standalone()) { st.textContent = "On iPhone, notifications only work from the home-screen app: tap Share → Add to Home Screen, then open Side Quests from that icon."; btn.hidden = true; return; }
  if (!("Notification" in window) || !("PushManager" in window)) { st.textContent = "This browser doesn't support notifications."; btn.hidden = true; return; }
  if (Notification.permission === "denied") { st.textContent = "Notifications are blocked. Turn them on in your phone's settings for Side Quests."; btn.hidden = true; return; }
  if (Notification.permission === "granted" && me?.web_push) { st.textContent = "On for this device."; btn.textContent = "Re-register this device"; $("pushTest").hidden = false; return; }
  st.textContent = "Get a ping when " + (partner?.display_name || "your partner") + " sends, accepts or finishes a mission.";
  btn.textContent = "Turn on notifications";
}
const b64ToBytes = (b64) => { const p = "=".repeat((4 - (b64.length % 4)) % 4); const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
async function serverKey() {
  const { data, error } = await sb.functions.invoke("notify", { body: { get_key: true } });
  if (error || !data?.publicKey) throw new Error("server isn't set up for notifications yet (update the notify function)");
  return data.publicKey;
}
const sameKey = (sub, key) => {
  try {
    const a = new Uint8Array(sub.options.applicationServerKey), b = b64ToBytes(key);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  } catch { return false; }
};
$("pushBtn").onclick = async () => {
  try {
    const perm = await Notification.requestPermission(); // must come first, straight from the tap
    if (perm !== "granted") return pushStatus();
    const key = await serverKey();
    const reg = swReg || (await navigator.serviceWorker.ready);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    const { error } = await sb.from("profiles").update({ web_push: sub.toJSON() }).eq("id", me.id);
    if (error) throw error;
    me.web_push = sub.toJSON(); toast("Notifications on"); pushStatus();
  } catch (e) { toast("Couldn't turn on notifications: " + (e.message || e)); }
};
$("pushTest").onclick = async () => {
  const { data, error } = await sb.functions.invoke("notify", { body: { test: true } });
  if (error) return toast("Test failed: " + error.message);
  toast(data?.web ? "Sent. It should pop up in a few seconds." : "Server couldn't deliver it: " + (data?.reason || "unknown"));
};

// ---------- render ----------
function render() {
  if (!me || !map) return;
  const h = hearts();
  $("hearts").textContent = h; $("rank").textContent = rankFor(h);
  const todo = missions.filter((m) => m.to_id === session.user.id && (m.status === "open" || m.status === "active")).length;
  $("logCount").textContent = todo ? "· " + todo : "";
  $("hint").textContent = "Long-press the map to add a mission";
  drawPins(); drawCard();
  if (!$("sLog").hidden) renderLog();
  if (isIOS && !standalone() && !$("banner").dataset.kind) {
    banner("Tip: tap Share → Add to Home Screen to use Side Quests like an app and get notifications.", "install");
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && session) load(); });

// ---------- start ----------
sb.auth.onAuthStateChange((_e, s) => {
  const changed = (s?.user.id || null) !== (session?.user.id || null);
  session = s;
  if (changed) { subscribe(); load(); }
});
const { data } = await sb.auth.getSession();
session = data.session; subscribe(); load();
