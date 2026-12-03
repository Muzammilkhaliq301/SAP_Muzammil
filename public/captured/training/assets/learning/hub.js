/* Learning Hub interactions on the captured learning.sap.com pages:
   course catalog, course view + enroll, certification subscribe + assessment. */
(function () {
  var PAGE = 24;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem("sap-clone-session") || sessionStorage.getItem("sap-clone-session") || "null");
    } catch (e) {
      return null;
    }
  }

  function saveSession(s) {
    try {
      var v = JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || null });
      if (localStorage.getItem("sap-clone-session")) localStorage.setItem("sap-clone-session", v);
      else sessionStorage.setItem("sap-clone-session", v);
    } catch (e) {}
  }

  function loginRedirect() {
    location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
  }

  var apiBasePromise = null;
  function apiBase() {
    if (!apiBasePromise) {
      apiBasePromise = (async function () {
        var hosts = location.hostname === "localhost" || location.hostname === "127.0.0.1";
        var candidates = hosts ? ["http://127.0.0.1:8001/api/v1", "http://127.0.0.1:8000/api/v1", "/api/v1"] : ["/api/v1"];
        for (var i = 0; i < candidates.length; i++) {
          try {
            var r = await fetch(candidates[i] + "/health");
            if (r.ok) return candidates[i];
          } catch (e) {}
        }
        return candidates[0];
      })();
    }
    return apiBasePromise;
  }

  async function refresh(s) {
    try {
      var r = await fetch((await apiBase()) + "/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (!r.ok) return null;
      var next = await r.json();
      saveSession(next);
      return next;
    } catch (e) {
      return null;
    }
  }

  async function call(path, opts) {
    opts = opts || {};
    var s = readSession();
    if (!s) {
      if (opts.quiet) return null;
      loginRedirect();
      throw new Error("Sign in to continue.");
    }
    if (s.expires_at && s.expires_at * 1000 - Date.now() < 60000) {
      s = await refresh(s);
      if (!s) {
        if (opts.quiet) return null;
        loginRedirect();
        throw new Error("Session expired.");
      }
    }
    async function once(session) {
      return fetch((await apiBase()) + path, {
        method: opts.method || (opts.body ? "POST" : "GET"),
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    }
    var r = await once(s);
    if (r.status === 401) {
      var s2 = await refresh(s);
      if (!s2) {
        if (opts.quiet) return null;
        loginRedirect();
        throw new Error("Session expired.");
      }
      r = await once(s2);
    }
    if (!r.ok) {
      if (opts.quiet) return null;
      var d = null;
      try { d = await r.json(); } catch (e) {}
      throw new Error((d && d.detail) || "Request failed " + r.status);
    }
    return r.status === 204 ? null : r.json();
  }

  function clearSubscriptionOnce() {
    try {
      if (localStorage.getItem("sap-lh-sub-reset") === "1") return;
      localStorage.removeItem("sap-lh-subscription");
      localStorage.setItem("sap-lh-sub-reset", "1");
    } catch (e) {}
  }

  function subscription() {
    clearSubscriptionOnce();
    try { return JSON.parse(localStorage.getItem("sap-lh-subscription") || "null"); } catch (e) { return null; }
  }

  function setSubscription(plan) {
    var value = { plan: plan, since: new Date().toISOString(), attempts: /professional/i.test(plan) ? 6 : 4 };
    localStorage.setItem("sap-lh-subscription", JSON.stringify(value));
    return value;
  }

  function clearSubscription() {
    try { localStorage.removeItem("sap-lh-subscription"); } catch (e) {}
  }

  function planPrice(plan) {
    if (/professional/i.test(plan)) return { amount: "€1,200", note: "per user / year" };
    if (/student/i.test(plan)) return { amount: "€0", note: "student edition" };
    return { amount: "€249", note: "per user / year" };
  }

  function cardDigits(value) {
    return String(value || "").replace(/\D/g, "").slice(0, 16);
  }

  function luhn(num) {
    if (num.length !== 16) return false;
    var sum = 0;
    var alt = false;
    for (var i = num.length - 1; i >= 0; i--) {
      var n = num.charCodeAt(i) - 48;
      if (alt) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  function cardBrand(num) {
    if (/^4/.test(num)) return "Visa";
    if (/^3[47]/.test(num)) return "Amex";
    if (/^(5[1-5]|2[2-7])/.test(num)) return "Mastercard";
    return "";
  }

  function expiryOk(value) {
    var match = /^(\d{2})\/(\d{2})$/.exec(value);
    if (!match) return false;
    var month = Number(match[1]);
    if (month < 1 || month > 12) return false;
    var end = new Date(2000 + Number(match[2]), month, 1);
    return end > new Date();
  }

  function paymentPopup(plan) {
    var price = planPrice(plan);
    openModal(
      '<p class="hub-kicker">Payment</p><h2>' + esc(plan) + "</h2>" +
      '<div class="hub-pay"><strong>' + esc(price.amount) + "</strong><span>" + esc(price.note) + "</span></div>" +
      '<label class="hub-field">Name on card<input id="hub-pay-name" autocomplete="off"></label>' +
      '<label class="hub-field hub-card-line">Card number<input id="hub-pay-card" inputmode="numeric" autocomplete="off" maxlength="19" placeholder="•••• •••• •••• ••••"><span class="hub-brand" id="hub-pay-brand"></span></label>' +
      '<div class="hub-pay-row"><label class="hub-field">Expiry<input id="hub-pay-exp" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="MM/YY"></label>' +
      '<label class="hub-field">CVV<input id="hub-pay-cvc" type="password" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="•••"></label></div>' +
      '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-pay-cancel" style="width:auto">Cancel</button>' +
      '<button class="hub-btn" type="button" id="hub-pay-stop" style="width:auto" disabled>Pay ' + esc(price.amount) + "</button></div>"
    );
    var card = document.getElementById("hub-pay-card");
    var exp = document.getElementById("hub-pay-exp");
    var cvc = document.getElementById("hub-pay-cvc");
    var brand = document.getElementById("hub-pay-brand");
    var pay = document.getElementById("hub-pay-stop");
    function paint() {
      var num = cardDigits(card.value);
      brand.textContent = cardBrand(num);
      pay.disabled = !(luhn(num) && expiryOk(exp.value) && /^\d{3}$/.test(cvc.value));
    }
    card.addEventListener("input", function () {
      card.value = cardDigits(card.value).replace(/(\d{4})(?=\d)/g, "$1 ");
      paint();
    });
    exp.addEventListener("input", function () {
      var digits = cardDigits(exp.value).slice(0, 4);
      exp.value = digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
      paint();
    });
    cvc.addEventListener("input", function () {
      cvc.value = cardDigits(cvc.value).slice(0, 3);
      paint();
    });
    function wipe() {
      card.value = "";
      exp.value = "";
      cvc.value = "";
      brand.textContent = "";
      pay.disabled = true;
    }
    document.getElementById("hub-pay-cancel").onclick = function () {
      wipe();
      closeModal();
    };
    pay.onclick = function () {
      if (pay.disabled) return;
      wipe();
    };
  }

  function toast(message) {
    var el = document.getElementById("hub-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "hub-toast";
      el.className = "hub-toast";
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("open");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("open"); }, 2800);
  }

  function ensureStyles() {
    if (document.getElementById("hub-styles")) return;
    var style = document.createElement("style");
    style.id = "hub-styles";
    style.textContent = [
      ".hub-toolbar{display:flex;gap:12px;align-items:center;margin:0 0 16px;flex-wrap:wrap}",
      ".hub-toolbar input,.hub-toolbar select{font:inherit;border:1px solid #d5dadd;border-radius:8px;padding:8px 12px;background:#fff;color:#1d2d3e}",
      ".hub-toolbar input{min-width:240px;flex:1}",
      ".hub-more{margin:20px 0 8px}",
      ".hub-course{background:#f5f6f7;min-height:60vh;font-family:72,Arial,Helvetica,sans-serif;color:#1d2d3e}",
      ".hub-wrap{max-width:1180px;margin:0 auto;padding:20px 28px 64px}",
      ".hub-crumbs{font-size:13px;color:#556b82;margin:0 0 18px}",
      ".hub-crumbs a{color:#0070f2;text-decoration:none}",
      ".hub-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:28px;align-items:start}",
      ".hub-hero{background:#fff;border-radius:16px;padding:28px 32px 8px;box-shadow:0 1px 4px rgba(30,45,60,.08)}",
      ".hub-kicker{color:#0070f2;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin:0 0 8px}",
      ".hub-hero h1{font-size:34px;font-weight:400;line-height:1.2;margin:0 0 12px}",
      ".hub-meta{display:flex;flex-wrap:wrap;gap:8px 0;list-style:none;padding:0;margin:0 0 18px;color:#556b82;font-size:14px}",
      ".hub-meta li{display:flex;align-items:center}",
      ".hub-meta li+li:before{content:'•';margin:0 10px;color:#a0aab4}",
      ".hub-tabs{display:flex;gap:4px;border-bottom:1px solid #e5e5e5;margin:8px 0 0}",
      ".hub-tabs button{background:none;border:0;border-bottom:3px solid transparent;padding:12px 16px;font:inherit;font-weight:600;color:#556b82;cursor:pointer}",
      ".hub-tabs button.active{color:#0070f2;border-bottom-color:#0070f2}",
      ".hub-panel{background:#fff;border-radius:0 0 16px 16px;padding:8px 32px 28px;box-shadow:0 1px 4px rgba(30,45,60,.08);margin-top:-8px}",
      ".hub-panel h2{font-size:20px;margin:22px 0 8px}",
      ".hub-panel p{font-size:16px;line-height:1.55;margin:0 0 12px}",
      ".hub-panel ul{margin:0;padding-left:18px}",
      ".hub-panel li{margin:0 0 8px;line-height:1.45}",
      ".hub-unit{border:1px solid #e5e5e5;border-radius:10px;margin:0 0 10px;background:#fff}",
      ".hub-unit button{width:100%;text-align:left;background:none;border:0;padding:14px 16px;font:inherit;font-weight:650;cursor:pointer;display:flex;justify-content:space-between;gap:12px}",
      ".hub-unit .hub-unit-body{padding:0 16px 14px;color:#223548;font-size:15px;line-height:1.5}",
      ".hub-side{position:sticky;top:16px;background:#fff;border-radius:16px;padding:22px;box-shadow:0 1px 4px rgba(30,45,60,.08)}",
      ".hub-side h2{font-size:18px;margin:0 0 6px}",
      ".hub-side p{color:#556b82;font-size:14px;margin:0 0 16px}",
      ".hub-btn{display:inline-flex;align-items:center;justify-content:center;width:100%;border:0;border-radius:8px;padding:12px 16px;font:inherit;font-weight:700;cursor:pointer;background:#0070f2;color:#fff;text-decoration:none}",
      ".hub-btn:hover{background:#0064d9}",
      ".hub-btn.secondary{background:#fff;color:#0070f2;border:1px solid #0070f2;margin-top:10px}",
      ".hub-btn:disabled{opacity:.6;cursor:default}",
      ".hub-badge{display:inline-block;background:#e8f6ec;color:#1e7b34;border-radius:12px;padding:2px 8px;font-size:12px;font-weight:700}",
      ".hub-progress{height:8px;background:#e5e5e5;border-radius:8px;overflow:hidden;margin:0 0 8px}",
      ".hub-progress > span{display:block;height:100%;background:#0070f2}",
      ".hub-card{position:relative}",
      ".hub-mini{position:absolute;right:12px;bottom:12px;z-index:2;border:1px solid #0070f2;background:#fff;color:#0070f2;border-radius:8px;padding:6px 12px;font:inherit;font-weight:700;cursor:pointer}",
      ".hub-mini.on{background:#0070f2;color:#fff}",
      ".hub-unit.done{border-color:#1e7b34}",
      ".hub-unit.current{border-color:#0070f2}",
      ".hub-seat{font-size:13px;color:#556b82;margin:0 0 12px}",
      ".hub-block{margin-top:28px;background:#fff;border-radius:16px;padding:22px 28px;box-shadow:0 1px 4px rgba(30,45,60,.08)}",
      ".hub-block h2{font-size:20px;margin:0 0 6px;font-weight:400}",
      ".hub-row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #eee}",
      ".hub-row a{color:#0070f2;text-decoration:none;font-weight:650}",
      ".hub-row .hub-mini{position:static}",
      ".hub-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100000;display:none;align-items:center;justify-content:center;padding:24px}",
      ".hub-overlay.open{display:flex}",
      ".hub-modal{background:#fff;border-radius:16px;max-width:640px;width:100%;max-height:88vh;overflow:auto;padding:28px 32px;font-family:72,Arial,Helvetica,sans-serif;color:#1d2d3e}",
      ".hub-modal h2{font-size:26px;font-weight:400;margin:0 0 8px}",
      ".hub-modal .hub-lead{color:#556b82;margin:0 0 18px;line-height:1.5}",
      ".hub-plan{display:block;border:1px solid #d5dadd;border-radius:12px;padding:14px 16px;margin:0 0 10px;cursor:pointer}",
      ".hub-plan:has(input:checked){border-color:#0070f2;background:#f5f9ff}",
      ".hub-plan strong{display:block}",
      ".hub-plan span{color:#556b82;font-size:13px}",
      ".hub-pay{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 16px}",
      ".hub-pay strong{font-size:28px;font-weight:400}",
      ".hub-field{display:block;font-size:13px;font-weight:700;margin:0 0 12px}",
      ".hub-field input{display:block;width:100%;box-sizing:border-box;margin-top:6px;font:inherit;font-weight:400;border:1px solid #d5dadd;border-radius:8px;padding:10px 12px}",
      ".hub-card-line{position:relative}",
      ".hub-card-line input{padding-right:92px}",
      ".hub-brand{position:absolute;right:12px;bottom:11px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#556b82}",
      ".hub-pay-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
      ".hub-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}",
      ".hub-actions .hub-btn{width:auto;padding:10px 18px}",
      ".hub-q{margin:0 0 16px}",
      ".hub-q label{display:block;margin:6px 0;cursor:pointer}",
      ".hub-cert{border:1px solid #d1efff;background:#f5fbff;border-radius:12px;padding:18px}",
      ".hub-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1d2d3e;color:#fff;padding:12px 18px;border-radius:8px;z-index:100001;display:none;font-family:72,Arial,Helvetica,sans-serif}",
      ".hub-toast.open{display:block}",
      "@media(max-width:900px){.hub-layout{grid-template-columns:1fr}.hub-side{position:static}}",
    ].join("");
    document.head.appendChild(style);
  }

  function modalShell() {
    var overlay = document.getElementById("hub-overlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "hub-overlay";
    overlay.className = "hub-overlay";
    overlay.innerHTML = '<div class="hub-modal" id="hub-modal"></div>';
    overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.classList.remove("open"); });
    document.body.appendChild(overlay);
    return overlay;
  }

  function openModal(html) {
    ensureStyles();
    var overlay = modalShell();
    document.getElementById("hub-modal").innerHTML = html;
    overlay.classList.add("open");
    return overlay;
  }

  function closeModal() {
    var overlay = document.getElementById("hub-overlay");
    if (overlay) overlay.classList.remove("open");
  }

  var catalogPromise = null;
  function catalog() {
    if (!catalogPromise) {
      catalogPromise = fetch("/captured/training/assets/learning/hub-courses.json").then(function (r) {
        if (!r.ok) throw new Error("catalog");
        return r.json();
      });
    }
    return catalogPromise;
  }

  var ENROLL_LIMIT = 3;
  var PROGRESS_KEY = "sap-lh-course-progress";

  function normTitle(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function localProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}"); } catch (e) { return {}; }
  }

  function writeLocal(map) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function card(course) {
    var bits = [course.level, course.code, course.hours ? course.hours + " hr" : ""].filter(Boolean);
    var mine = enrolledByTitle[normTitle(course.title)];
    var progress = progressFor(course);
    var pct = percentOf(mine, progress);
    var action = mine
      ? '<button type="button" class="hub-mini on" data-remove-id="' + esc(mine.id) + '" data-slug="' + esc(course.slug) + '" data-title="' + esc(course.title) + '">' + (pct ? pct + "% · Remove" : "Remove") + "</button>"
      : '<button type="button" class="hub-mini" data-add="' + esc(course.slug) + '">Add</button>';
    return '<div class="hub-card"><a href="/learning/courses/' + esc(course.slug) + '">' +
      '<div class="Tile_tile__r9GEF CardElements_tile__zw3Xr" data-palette="SystemSubtle">' +
      '<div class="Tile_content__nSXp_ CardElements_content__6Xovk"><article><div class="ResourceCard_wrapper__w7HQC"><div class="CardElements_cardBody__IB8If">' +
      '<div class="CardObjectTypeLabel_label__O9DyO"><span class="CardObjectTypeLabel_title__RxFoP">' + esc(course.type || "Course") + "</span></div>" +
      '<h3 class="Tile_title__7KkpR CardElements_title__yLNjy" title="' + esc(course.title) + '">' + esc(course.title) + "</h3>" +
      '<div class="Tile_description__CAzRF CardElements_description__14WC2"><p>' + esc(course.description) + "</p></div>" +
      "</div></div></article></div>" +
      '<ul class="TextList_textList__7kI8C CardDetailsLabels_container__vGT2V"><li class="TextList_item__8QkSr">' + esc(bits.join(" • ")) + (pct ? " • " + pct + "% complete" : "") + "</li></ul>" +
      "</div></a>" + action + "</div>";
  }

  var enrolledByTitle = {};
  var progressMap = {};

  function progressFor(course) {
    if (progressMap[course.slug]) return progressMap[course.slug];
    var title = normTitle(course.title);
    var keys = Object.keys(progressMap);
    for (var i = 0; i < keys.length; i++) {
      var entry = progressMap[keys[i]];
      if (entry && normTitle(entry.title) === title) return entry;
    }
    return null;
  }

  function percentOf(row, progress) {
    if (row && row.status === "completed") return 100;
    var total = progress && progress.total ? progress.total : 8;
    var done = progress && progress.done ? progress.done.length : 0;
    return done ? Math.round(done / total * 100) : 0;
  }

  function seatsUsed() {
    var n = 0;
    Object.keys(enrolledByTitle).forEach(function (title) {
      var row = enrolledByTitle[title];
      if (row && row.status !== "completed") n++;
    });
    return n;
  }

  function mergeProgress(serverMap) {
    var local = localProgress();
    var map = Object.assign({}, local, serverMap || {});
    Object.keys(local).forEach(function (slug) {
      var here = local[slug];
      var remote = (serverMap || {})[slug];
      if (!remote || (here.done || []).length > (remote.done || []).length) map[slug] = here;
    });
    return map;
  }

  async function loadLearningState() {
    if (!readSession()) { enrolledByTitle = {}; progressMap = localProgress(); return; }
    var mine = await call("/me/learnings", { quiet: true });
    var state = await call("/me/state", { quiet: true });
    enrolledByTitle = {};
    (mine || []).forEach(function (it) { enrolledByTitle[normTitle(it.title)] = it; });
    var serverMap = (state && state.courseProgress) || {};
    progressMap = mergeProgress(serverMap);
    writeLocal(progressMap);
    if (readSession() && JSON.stringify(progressMap) !== JSON.stringify(serverMap)) {
      call("/me/state", { method: "PATCH", body: { data: { courseProgress: progressMap } }, quiet: true }).catch(function () {});
    }
  }

  async function saveProgress(slug, entry) {
    var state = (await call("/me/state")) || {};
    var map = Object.assign({}, localProgress(), state.courseProgress || {});
    if (entry) map[slug] = entry;
    else delete map[slug];
    writeLocal(map);
    progressMap = map;
    await call("/me/state", { method: "PATCH", body: { data: { courseProgress: map } } });
  }

  function courseBySlug(courses, slug) {
    return courses.find(function (c) { return c.slug === slug; });
  }

  async function addCourse(course) {
    var key = normTitle(course.title);
    if (!enrolledByTitle[key] && seatsUsed() >= ENROLL_LIMIT) {
      throw new Error("You can have 3 courses in progress. Complete or remove one before adding another.");
    }
    var row = await call("/me/learnings", { method: "POST", body: { title: course.title, kind: course.type === "Learning Journey" ? "journey" : "course" } });
    await call("/me/saved", { method: "POST", body: { title: course.title, url: "/learning/courses/" + course.slug } });
    enrolledByTitle[key] = row;
    if (!progressMap[course.slug]) {
      await saveProgress(course.slug, { done: [], total: 8, title: course.title, lastUnit: 0 });
    }
    return row;
  }

  async function removeCourse(row, slug) {
    await call("/me/learnings/" + row.id, { method: "DELETE" });
    var saved = (await call("/me/saved", { quiet: true })) || [];
    var match = saved.find(function (it) { return it.url === "/learning/courses/" + slug || normTitle(it.title) === normTitle(row.title); });
    if (match) await call("/me/saved/" + match.id, { method: "DELETE" });
    if (slug) await saveProgress(slug, null);
    delete enrolledByTitle[normTitle(row.title)];
  }

  async function mountCatalog() {
    if (location.pathname.replace(/\/$/, "") !== "/learning/courses") return;
    var grid = document.querySelector(".Grid_gridWrapper__zbeq0");
    if (!grid) return;
    ensureStyles();
    var courses = [];
    try { courses = await catalog(); } catch (e) { return; }
    await loadLearningState();
    var toolbar = document.createElement("div");
    toolbar.className = "hub-toolbar";
    toolbar.innerHTML = '<input id="hub-q" type="search" placeholder="Search courses" aria-label="Search courses">' +
      '<select id="hub-level" aria-label="Level"><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>' +
      '<select id="hub-type" aria-label="Type"><option value="">All types</option><option>Course</option><option>Learning Journey</option></select>' +
      '<label class="hub-mini" style="position:static"><input type="checkbox" id="hub-mine"> My courses</label>';
    grid.parentNode.insertBefore(toolbar, grid);
    var shown = PAGE;
    function render() {
      var q = toolbar.querySelector("#hub-q").value.trim().toLowerCase();
      var level = toolbar.querySelector("#hub-level").value;
      var type = toolbar.querySelector("#hub-type").value;
      var onlyMine = toolbar.querySelector("#hub-mine").checked;
      var filtered = courses.filter(function (c) {
        if (onlyMine && !enrolledByTitle[normTitle(c.title)]) return false;
        if (level && c.level !== level) return false;
        if (type && c.type !== type) return false;
        if (!q) return true;
        return (c.title + " " + c.description + " " + c.product + " " + c.code).toLowerCase().indexOf(q) >= 0;
      });
      var slice = filtered.slice(0, shown);
      grid.innerHTML = slice.map(card).join("") || "<p>No courses match that search.</p>";
      var more = document.getElementById("hub-more");
      if (!more) {
        more = document.createElement("div");
        more.id = "hub-more";
        more.className = "hub-more";
        grid.parentNode.insertBefore(more, grid.nextSibling);
      }
      more.innerHTML = filtered.length > slice.length
        ? '<button class="hub-btn" style="width:auto" type="button" id="hub-show-more">Show more (' + slice.length + " of " + filtered.length + ")</button>"
        : "<p>" + filtered.length + " results</p>";
      var count = document.querySelector("h1, h2");
      var label = document.body.innerText.match(/(\d[\d,]*)\s+results/);
      if (label) {
        var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = walker.nextNode())) {
          if (/\d[\d,]*\s+results/.test(node.nodeValue)) {
            node.nodeValue = node.nodeValue.replace(/\d[\d,]*\s+results/, filtered.length + " results");
            break;
          }
        }
      }
      void count;
    }
    toolbar.addEventListener("input", function () { shown = PAGE; render(); });
    toolbar.addEventListener("change", function () { shown = PAGE; render(); });
    document.body.addEventListener("click", async function (e) {
      if (e.target && e.target.id === "hub-show-more") { shown += PAGE; render(); return; }
      var addBtn = e.target.closest && e.target.closest("[data-add]");
      var removeBtn = e.target.closest && e.target.closest("[data-remove-id]");
      if (!addBtn && !removeBtn) return;
      if (!addBtn && !removeBtn.closest(".hub-card")) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        if (addBtn) {
          var course = courseBySlug(courses, addBtn.getAttribute("data-add"));
          if (!course) return;
          await addCourse(course);
          toast("Added to My Learning.");
        } else {
          await removeCourse({ id: removeBtn.getAttribute("data-remove-id"), title: removeBtn.getAttribute("data-title") }, removeBtn.getAttribute("data-slug"));
          toast("Removed from My Learning.");
        }
        render();
      } catch (err) { if (err.message) toast(err.message); }
    });
    render();
  }

  function unitsFor(course) {
    var source = (course.objectives || course.description || "").replace(/\s+/g, " ").trim();
    var sentences = source.split(/(?<=\.)\s+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 40; });
    var names = ["Introduction", "Learning objectives", "Key concepts", "Process walkthrough", "Guided practice", "Business scenario", "Knowledge check", "Summary and next steps"];
    return names.map(function (name, i) {
      var body = sentences[i] || sentences[i % Math.max(sentences.length, 1)] || course.description || course.title;
      if (name === "Guided practice") body = "Work through the guided exercise for " + course.title + ". " + (sentences[0] || "");
      if (name === "Knowledge check") body = "Confirm you can perform the tasks in " + course.title + " before you mark this unit complete.";
      if (name === "Summary and next steps") body = "Review what you finished and continue with a related course. " + (course.product ? "Product: " + course.product + "." : "");
      return { title: (i + 1) + ". " + name, body: body };
    });
  }

  async function mountCourse() {
    var root = document.getElementById("hub-course");
    if (!root) return;
    ensureStyles();
    var slug = location.pathname.split("/").filter(Boolean).pop();
    var courses = [];
    try { courses = await catalog(); } catch (e) {}
    var course = courses.find(function (c) { return c.slug === slug; }) || {
      slug: slug,
      title: slug.replace(/-/g, " ").replace(/\b\w/g, function (m) { return m.toUpperCase(); }),
      description: "Open this course to review the learning objectives and enroll.",
      objectives: "",
      level: "Beginner",
      code: "",
      hours: "",
      product: "SAP",
      type: "Course",
    };
    var units = unitsFor(course);
    var openUnit = 0;
    var currentTab = "overview";
    var enrolled = null;
    var done = [];

    function percent() {
      if (enrolled && enrolled.status === "completed") return 100;
      if (!units.length) return 0;
      return Math.round(done.length / units.length * 100);
    }

    function nextIndex() {
      for (var i = 0; i < units.length; i++) if (done.indexOf(i) < 0) return i;
      return -1;
    }

    function resume() {
      var n = nextIndex();
      currentTab = "content";
      openUnit = n < 0 ? units.length - 1 : n;
    }

    function likeThis() {
      var pool = [];
      function take(match) {
        courses.forEach(function (c) {
          if (pool.length >= 3 || c.slug === course.slug) return;
          if (pool.some(function (x) { return x.slug === c.slug; })) return;
          if (match(c)) pool.push(c);
        });
      }
      take(function (c) { return c.product && c.product === course.product; });
      take(function (c) { return c.category && c.category === course.category; });
      take(function (c) { return c.level === course.level; });
      return pool.slice(0, 3);
    }

    function addable() {
      return courses.filter(function (c) {
        return c.slug !== course.slug && !enrolledByTitle[normTitle(c.title)];
      }).slice(0, 8);
    }

    function courseRow(c) {
      var mine = enrolledByTitle[normTitle(c.title)];
      var pct = percentOf(mine, progressFor(c));
      var action = mine
        ? '<a class="hub-mini on" href="/learning/courses/' + esc(c.slug) + '?resume=1">Continue' + (pct ? " · " + pct + "%" : "") + "</a>"
        : '<button type="button" class="hub-mini" data-add="' + esc(c.slug) + '">Add</button>';
      return '<div class="hub-row"><div><a href="/learning/courses/' + esc(c.slug) + '">' + esc(c.title) + '</a><div class="hub-seat">' +
        esc([c.level, c.product].filter(Boolean).join(" · ")) + (pct ? " · " + pct + "% complete" : "") + "</div></div>" + action + "</div>";
    }

    async function setDone(next) {
      if (!enrolled) enrolled = await addCourse(course);
      done = next;
      var nxt = nextIndex();
      await saveProgress(course.slug, { done: done, total: units.length, title: course.title, lastUnit: nxt < 0 ? units.length - 1 : nxt });
      var finished = units.length > 0 && done.length === units.length;
      if (finished && enrolled.status !== "completed") {
        enrolled = await call("/me/learnings/" + enrolled.id, { method: "PATCH", body: { status: "completed" } });
      } else if (!finished && enrolled.status === "completed") {
        enrolled = await call("/me/learnings/" + enrolled.id, { method: "PATCH", body: { status: "active" } });
      }
      enrolledByTitle[normTitle(course.title)] = enrolled;
    }

    function paint() {
      var meta = [course.level, course.code, course.hours ? course.hours + " hr +" : "", course.product].filter(Boolean);
      var pct = percent();
      var nxt = nextIndex();
      var onLesson = !!(enrolled && currentTab === "content" && openUnit === nxt && nxt >= 0);
      var label = !enrolled ? "Add course" : nxt < 0 ? "Review course" : onLesson ? "Complete unit and continue" : "Continue";
      var enrolledRows = courses.filter(function (c) { return enrolledByTitle[normTitle(c.title)]; });
      root.innerHTML =
        '<div class="hub-wrap"><p class="hub-crumbs"><a href="/learning">Home</a> / <a href="/learning/browse">Browse</a> / <a href="/learning/courses">Courses</a> / ' + esc(course.title) + "</p>" +
        '<div class="hub-layout"><div><div class="hub-hero"><p class="hub-kicker">' + esc(course.type || "Course") + "</p><h1>" + esc(course.title) + "</h1>" +
        '<ul class="hub-meta">' + meta.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>" +
        '<div class="hub-tabs"><button type="button" data-tab="overview">Overview</button><button type="button" data-tab="content">Course content</button></div></div>' +
        '<div class="hub-panel" id="hub-panel"></div></div>' +
        '<aside class="hub-side"><h2>' + (enrolled ? (enrolled.status === "completed" ? "Completed" : "In progress") : "Ready to start?") + "</h2>" +
        '<div class="hub-progress" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
        "<p>" + (enrolled ? done.length + " of " + units.length + " units · " + pct + "% complete" : "Add this course to save it and keep your place.") + "</p>" +
        (enrolled && nxt >= 0 ? "<p>Next: " + esc(units[nxt].title) + "</p>" : "") +
        (enrolled && enrolled.status === "completed" ? '<p><span class="hub-badge">Completed</span></p>' : "") +
        '<p class="hub-seat">' + seatsUsed() + " of " + ENROLL_LIMIT + " courses in progress</p>" +
        '<button class="hub-btn" type="button" id="hub-enroll">' + label + "</button>" +
        (enrolled ? '<button class="hub-btn secondary" type="button" id="hub-unenroll">Remove course</button>' : "") +
        '<p style="margin-top:18px"><a href="/learning/my-learning/activity">View enrolled courses</a></p></aside></div>' +
        '<section class="hub-block"><h2>Enrolled courses</h2><p class="hub-seat">Courses you added are saved here. Continue opens the next unit.</p>' +
        (enrolledRows.length ? enrolledRows.map(courseRow).join("") : '<p class="hub-seat">No enrolled courses yet. Add this one, or pick from the list below.</p>') +
        "</section>" +
        '<section class="hub-block"><h2>Add a course</h2><p class="hub-seat">Eight courses you can add. You can keep 3 in progress at a time.</p>' +
        (addable().map(courseRow).join("") || '<p class="hub-seat">No more courses to add.</p>') +
        "</section>" +
        '<section class="hub-block"><h2>Courses like this one</h2><p class="hub-seat">At least 3 related courses. Adding one uses an open enrollment.</p>' +
        (likeThis().map(courseRow).join("") || '<p class="hub-seat">No related courses found.</p>') +
        "</section></div>";

      var panel = document.getElementById("hub-panel");
      function show(tab) {
        currentTab = tab;
        root.querySelectorAll(".hub-tabs button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === tab); });
        if (tab === "content") {
          panel.innerHTML = "<h2>Course content</h2><p>" + (enrolled ? "Continue saves this unit and opens the next one. Your place is kept when you come back." : "Add the course to save which unit you are on.") + "</p>" +
            units.map(function (u, i) {
              var finished = done.indexOf(i) >= 0;
              var cls = finished ? " done" : (openUnit === i ? " current" : "");
              return '<div class="hub-unit' + cls + '"><button type="button" data-unit="' + i + '"><span>' + (finished ? "✓ " : "") + esc(u.title) + '</span><span>' + (openUnit === i ? "−" : "+") + "</span></button>" +
                (openUnit === i ? '<div class="hub-unit-body"><p>' + esc(u.body) + '</p><button type="button" class="hub-btn" style="width:auto;margin-top:8px" data-toggle="' + i + '">' + (finished ? "Mark incomplete" : "Mark unit complete") + "</button></div>" : "") + "</div>";
            }).join("");
        } else {
          var goals = (course.objectives || "").split(/(?<=\.)\s+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 20; }).slice(0, 6);
          panel.innerHTML = "<h2>About this course</h2><p>" + esc(course.description) + "</p>" +
            (goals.length ? "<h2>Learning objectives</h2><ul>" + goals.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul>" : "") +
            "<h2>Product</h2><p>" + esc(course.product || "SAP") + (course.category ? " · " + esc(course.category) : "") + "</p>";
        }
      }
      show(currentTab);
      root.onclick = async function (e) {
        var addBtn = e.target.closest && e.target.closest("[data-add]");
        if (addBtn) {
          e.preventDefault();
          var picked = courseBySlug(courses, addBtn.getAttribute("data-add"));
          if (!picked) return;
          try {
            await addCourse(picked);
            toast("Saved " + normTitle(picked.title) + ".");
            paint();
          } catch (err) { if (err.message) toast(err.message); }
          return;
        }
        var toggle = e.target.getAttribute && e.target.getAttribute("data-toggle");
        if (toggle == null && e.target.closest) {
          var toggleHost = e.target.closest("[data-toggle]");
          toggle = toggleHost && toggleHost.getAttribute("data-toggle");
        }
        if (toggle != null) {
          var index = Number(toggle);
          var marking = done.indexOf(index) < 0;
          var next = done.filter(function (n) { return n !== index; });
          if (marking) next.push(index);
          next.sort(function (a, b) { return a - b; });
          try {
            await setDone(next);
            if (marking) resume();
            if (done.length === units.length) toast("Course completed.");
            else if (marking) toast("Saved. Continue with " + units[openUnit].title + ".");
            paint();
          } catch (err) { if (err.message) toast(err.message); }
          return;
        }
        var tab = e.target.getAttribute && e.target.getAttribute("data-tab");
        if (!tab && e.target.closest) {
          var tabHost = e.target.closest("[data-tab]");
          tab = tabHost && tabHost.getAttribute("data-tab");
        }
        if (tab) { show(tab); return; }
        var unit = e.target.getAttribute && e.target.getAttribute("data-unit");
        if (unit == null && e.target.closest) {
          var host = e.target.closest("[data-unit]");
          unit = host && host.getAttribute("data-unit");
        }
        if (unit != null) { openUnit = openUnit === Number(unit) ? -1 : Number(unit); show("content"); return; }
        if (e.target.id === "hub-enroll" || (e.target.closest && e.target.closest("#hub-enroll"))) {
          try {
            if (!enrolled) {
              enrolled = await addCourse(course);
              toast("Course saved. Pick up at unit 1 whenever you come back.");
            }
            var step = nextIndex();
            if (step >= 0 && currentTab === "content" && openUnit === step) {
              var advance = done.concat([step]).sort(function (a, b) { return a - b; });
              await setDone(advance);
              resume();
              toast(done.length === units.length ? "Course completed." : "Saved. Continue with " + units[openUnit].title + ".");
            } else {
              resume();
            }
            paint();
          } catch (err) { if (err.message) toast(err.message); }
          return;
        }
        if (e.target.id === "hub-unenroll" || (e.target.closest && e.target.closest("#hub-unenroll"))) {
          if (!enrolled) return;
          try {
            await removeCourse(enrolled, course.slug);
            enrolled = null;
            done = [];
            currentTab = "overview";
            toast("Course removed.");
            paint();
          } catch (err) { toast(err.message); }
        }
      };
    }

    paint();
    try {
      if (readSession()) await loadLearningState();
      else progressMap = localProgress();
      enrolled = enrolledByTitle[normTitle(course.title)] || null;
      var saved = progressFor(course);
      done = ((saved && saved.done) || []).map(Number).filter(function (n, i, all) {
        return n >= 0 && n < units.length && all.indexOf(n) === i;
      });
      if (enrolled && enrolled.status === "completed" && done.length < units.length) done = units.map(function (_, i) { return i; });
      if (enrolled && done.length && nextIndex() >= 0) resume();
      paint();
    } catch (e) {}
  }

  function certTitle() {
    var h1 = document.querySelector("h1");
    return h1 ? h1.textContent.trim() : document.title.replace(/\s*\|.*$/, "");
  }

  function subscribeModal(onDone) {
    openModal(
      "<h2>Subscribe to get certified</h2>" +
      '<p class="hub-lead">SAP Certification exam attempts are included with an SAP Learning Hub subscription. Choose a plan, then take the assessment for this certification.</p>' +
      '<label class="hub-plan"><input type="radio" name="hub-plan" value="SAP Learning Hub" checked> <strong>SAP Learning Hub</strong><span>Digital learning, practice systems, live sessions, and 4 certification attempts.</span></label>' +
      '<label class="hub-plan"><input type="radio" name="hub-plan" value="SAP Learning Hub, professional edition"> <strong>SAP Learning Hub, professional edition</strong><span>Everything in Learning Hub, plus 6 certification attempts and a cloud practice system.</span></label>' +
      '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-sub-cancel" style="width:auto">Cancel</button><button class="hub-btn" type="button" id="hub-sub-go" style="width:auto">Subscribe</button></div>'
    );
    document.getElementById("hub-sub-cancel").onclick = closeModal;
    document.getElementById("hub-sub-go").onclick = function () {
      var picked = document.querySelector('input[name="hub-plan"]:checked');
      paymentPopup(picked ? picked.value : "SAP Learning Hub");
    };
    void onDone;
  }

  function assessmentModal(title) {
    var questions = [
      { q: "What do you need before booking this exam?", options: ["A Learning Hub subscription that includes certification attempts", "Only a free SAP.com account", "An on-premise installation"], answer: 0 },
      { q: "Where should you prepare for " + title + "?", options: ["The recommended learning journey on this page", "A public blog post", "The shopping cart"], answer: 0 },
      { q: "What do you receive after you pass?", options: ["A digital SAP certificate", "A software license key", "A trial system"], answer: 0 },
    ];
    var step = 0;
    var correct = 0;
    function paint() {
      if (step >= questions.length) {
        var passed = correct >= 2;
        openModal(
          '<div class="hub-cert"><p class="hub-kicker">SAP Certification</p><h2>' + (passed ? "Certificate earned" : "Not quite yet") + "</h2>" +
          "<p>" + (passed
            ? "You passed the assessment for <strong>" + esc(title) + "</strong>. Your certificate is saved under My Learning → Certifications."
            : "You scored " + correct + " of " + questions.length + ". Review the learning journey and try again.") + "</p></div>" +
          '<div class="hub-actions"><button class="hub-btn" type="button" id="hub-cert-close" style="width:auto">' + (passed ? "View in Certifications" : "Close") + "</button></div>"
        );
        document.getElementById("hub-cert-close").onclick = function () {
          closeModal();
          if (passed) location.href = "/learning/my-learning/certifications";
        };
        if (passed && readSession()) {
          call("/me/saved", { method: "POST", body: { title: "Certificate: " + title, url: location.pathname } }).catch(function () {});
        }
        return;
      }
      var item = questions[step];
      openModal(
        "<h2>Certification assessment</h2><p class=\"hub-lead\">" + esc(title) + " · Question " + (step + 1) + " of " + questions.length + "</p>" +
        '<div class="hub-q"><strong>' + esc(item.q) + "</strong>" +
        item.options.map(function (opt, i) { return '<label><input type="radio" name="hub-a" value="' + i + '"> ' + esc(opt) + "</label>"; }).join("") +
        "</div>" +
        '<div class="hub-actions"><button class="hub-btn" type="button" id="hub-next-q" style="width:auto">Continue</button></div>'
      );
      document.getElementById("hub-next-q").onclick = function () {
        var picked = document.querySelector('input[name="hub-a"]:checked');
        if (!picked) { toast("Select an answer."); return; }
        if (Number(picked.value) === item.answer) correct++;
        step++;
        paint();
      };
    }
    paint();
  }

  function startExam(title) {
    if (!readSession()) { loginRedirect(); return; }
    var sub = subscription();
    if (!sub) {
      subscribeModal(function () { assessmentModal(title); });
      return;
    }
    assessmentModal(title);
  }

  function bindCertification() {
    if (location.pathname.indexOf("/learning/certifications/") !== 0) return;
    ensureStyles();
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href*="go_to_exam"]');
      if (!a) return;
      e.preventDefault();
      startExam(certTitle());
    }, true);
  }

  function planFromSubscribe(node) {
    if (!node || (node.closest && node.closest("ds-contextual-navigation, header, nav, footer"))) return "";
    var label = (node.textContent || "").replace(/\s+/g, " ").trim();
    var href = (node.getAttribute && node.getAttribute("href")) || "";
    if (label === "Subscribe as partner" || href.indexOf("partneredge.sap.com") >= 0) return "SAP Learning Hub, professional edition";
    if (label === "Subscribe for free" || href.indexOf("/learning/free-student-edition") >= 0) return "SAP Learning Hub, student edition";
    if (label === "Get SAP Learning Hub" || label === "Subscribe" || href.indexOf("learning-hub.html") >= 0) return "SAP Learning Hub";
    return "";
  }

  function bindSubscriptions() {
    if (location.pathname.replace(/\/$/, "") !== "/learning/learninghub-subscriptions") return;
    ensureStyles();
    document.addEventListener("click", function (e) {
      var node = e.target.closest && e.target.closest("a, button");
      var plan = planFromSubscribe(node);
      if (!plan) return;
      e.preventDefault();
      e.stopPropagation();
      paymentPopup(plan);
    }, true);
  }

  var COOKIE_KEY = "sap-learning-cookie-ok";

  function hideCookieBanner() {
    document.querySelectorAll("#trustarc-banner-overlay, #truste-consent-track, #consent_blackbar").forEach(function (el) {
      el.remove();
    });
  }

  function releaseCookieBanner() {
    try {
      if (localStorage.getItem(COOKIE_KEY) === "1") hideCookieBanner();
    } catch (e) {}
    // The captured TrustArc overlay covers the viewport. Its click handler only
    // presses Understood, and that button has no listener, so the page stays blocked.
    document.querySelectorAll("#trustarc-banner-overlay").forEach(function (el) { el.remove(); });
    if (document.documentElement.dataset.hubCookie) return;
    document.documentElement.dataset.hubCookie = "1";
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest("#truste-consent-button, #truste-consent-close, #truste-close-button")) return;
      e.preventDefault();
      try { localStorage.setItem(COOKIE_KEY, "1"); } catch (err) {}
      hideCookieBanner();
    }, true);
  }

  function keepLearningNav() {
    if (document.documentElement.dataset.hubNav) return;
    document.documentElement.dataset.hubNav = "1";
    document.addEventListener("click", function (e) {
      var path = e.composedPath ? e.composedPath() : [];
      var a = null;
      for (var i = 0; i < path.length; i++) {
        if (path[i].tagName === "A") { a = path[i]; break; }
      }
      if (!a) a = e.target.closest && e.target.closest("a");
      if (!a || !a.getAttribute) return;
      var href = a.getAttribute("href") || "";
      var label = (a.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      var local = "";
      if (label === "SAP Logo") local = "/";
      else if (href.indexOf("https://learning.sap.com") === 0) local = href.replace("https://learning.sap.com", "/learning").split("#")[0];
      else if (href.indexOf("https://training.sap.com/training-course-schedule") === 0) local = "/learning/my-learning/instructor-led-training";
      else if (href.indexOf("https://architecture.learning.sap.com") === 0) local = "/learning/browse";
      if (!local || local === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      location.assign(local);
    }, true);
  }

  function boot() {
    clearSubscriptionOnce();
    keepLearningNav();
    releaseCookieBanner();
    mountCatalog();
    mountCourse();
    bindCertification();
    bindSubscriptions();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
