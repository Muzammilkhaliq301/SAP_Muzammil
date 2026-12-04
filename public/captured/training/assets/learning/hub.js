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

  function money(value) {
    return "€" + Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function planValue(plan) {
    if (/professional/i.test(plan)) return 1200;
    if (/student/i.test(plan)) return 0;
    return 249;
  }

  function planPrice(plan) {
    var value = planValue(plan);
    return { value: value, amount: money(value), note: /student/i.test(plan) ? "student edition" : "per user / year" };
  }

  /* What the signed-in learner may open: a Learning Hub subscription unlocks
     every premium course, a one-time purchase unlocks that course. */
  var ACCESS_KEY = "sap-lh-access";

  function access() {
    var a = null;
    try { a = JSON.parse(localStorage.getItem(ACCESS_KEY) || "null"); } catch (e) {}
    a = a || {};
    a.courses = a.courses || [];
    if (!a.subscription) {
      var sub = subscription();
      if (sub) a.subscription = sub;
    }
    return a;
  }

  function saveAccess(a) {
    try { localStorage.setItem(ACCESS_KEY, JSON.stringify({ courses: a.courses || [], subscription: a.subscription || null })); } catch (e) {}
    if (a.subscription && !subscription()) setSubscription(a.subscription.plan);
  }

  function subscribed() {
    var a = access();
    return !!(readSession() && a.subscription && !/student/i.test(a.subscription.plan));
  }

  function hasAccess(course) {
    if (!course || !course.premium) return true;
    if (!readSession()) return false;
    return subscribed() || access().courses.indexOf(course.slug) >= 0;
  }

  async function syncAccess() {
    if (!readSession()) return;
    var state = await call("/me/state", { quiet: true });
    var remote = state && state.learningAccess;
    if (!remote) return;
    var here = access();
    (remote.courses || []).forEach(function (slug) { if (here.courses.indexOf(slug) < 0) here.courses.push(slug); });
    if (remote.subscription) here.subscription = remote.subscription;
    saveAccess(here);
  }

  function signInModal(what) {
    openModal(
      '<p class="hub-kicker">Checkout</p><h2>Sign in to continue</h2>' +
      '<p class="hub-lead">Sign in with your SAP account to buy ' + esc(what) + ". Your purchase is saved to your account and your courses open on any device.</p>" +
      '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-si-cancel">Not now</button><button class="hub-btn" type="button" id="hub-si-go">Sign in</button></div>'
    );
    document.getElementById("hub-si-cancel").onclick = closeModal;
    document.getElementById("hub-si-go").onclick = loginRedirect;
  }

  function cardDigits(value) {
    return String(value || "").replace(/\D/g, "").slice(0, 19);
  }

  function luhn(num) {
    if (num.length < 13 || num.length > 19) return false;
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

  /* Checkout for a subscription plan or one premium course. Card details are
     only checked here in the browser: the card number, expiry and CVV are never
     sent or stored. The order keeps the card brand and last four digits. */
  function paymentPopup(plan, item) {
    item = item || { kind: "subscription", product: plan, plan: plan, value: planValue(plan) };
    var subscriptionBuy = item.kind === "subscription";
    var label = item.product;
    if (!readSession()) { signInModal(label); return; }
    var price = subscriptionBuy ? planPrice(item.plan) : { value: item.value, amount: money(item.value), note: "one-time purchase · lifetime access" };
    var vat = Math.round((price.value - price.value / 1.19) * 100) / 100;
    var includes = subscriptionBuy
      ? ["Every premium course and video lesson", "Live sessions and practice systems", (/professional/i.test(item.plan) ? "6" : "4") + " certification exam attempts", "Renews yearly · cancel anytime"]
      : ["All " + (item.lessons || "") + " lessons in this course", "Video lessons, readings and knowledge checks", "Record of completion in My Learning", "Lifetime access"];
    if (price.value === 0) {
      openModal(
        '<p class="hub-kicker">Checkout</p><h2>' + esc(label) + "</h2>" +
        '<p class="hub-lead">The student edition is free for students at participating universities. No card is needed.</p>' +
        '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-pay-cancel">Cancel</button><button class="hub-btn" type="button" id="hub-pay-free">Activate free edition</button></div>'
      );
      document.getElementById("hub-pay-cancel").onclick = closeModal;
      document.getElementById("hub-pay-free").onclick = function () { finish(this, "", ""); };
    } else {
      openModal(
        '<p class="hub-kicker">Secure checkout</p><h2>' + esc(label) + "</h2>" +
        '<div class="hub-checkout"><div class="hub-summary">' +
        '<div class="hub-sum-row"><span>' + esc(subscriptionBuy ? "Subscription" : "Premium course") + '</span><strong>' + esc(price.amount) + "</strong></div>" +
        '<div class="hub-sum-row hub-muted"><span>' + esc(price.note) + '</span><span>VAT incl. ' + esc(money(vat)) + "</span></div>" +
        '<ul class="hub-includes">' + includes.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
        '<div class="hub-sum-row hub-total"><span>Total due today</span><strong>' + esc(price.amount) + "</strong></div></div>" +
        '<form class="hub-cardform" id="hub-pay-form" autocomplete="off" novalidate>' +
        '<div class="hub-cards" aria-label="Accepted cards"><span>VISA</span><span>Mastercard</span><span>AMEX</span></div>' +
        '<label class="hub-field">Name on card<input id="hub-pay-name" autocomplete="off" placeholder="Full name"></label>' +
        '<label class="hub-field hub-card-line">Card number<input id="hub-pay-card" inputmode="numeric" autocomplete="off" maxlength="23" placeholder="1234 1234 1234 1234"><span class="hub-brand" id="hub-pay-brand"></span></label>' +
        '<div class="hub-pay-row"><label class="hub-field">Expiry<input id="hub-pay-exp" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="MM/YY"></label>' +
        '<label class="hub-field">CVV<input id="hub-pay-cvc" type="password" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="•••"></label></div>' +
        '<p class="hub-error" id="hub-pay-error" role="alert"></p>' +
        '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-pay-cancel">Cancel</button>' +
        '<button class="hub-btn" type="submit" id="hub-pay-go" disabled>Pay ' + esc(price.amount) + "</button></div>" +
        '<p class="hub-secure">Demo checkout: no payment is taken. Card details are checked in your browser and never sent or saved. Only the card type and last 4 digits appear on your receipt.</p>' +
        "</form></div>",
        "wide"
      );
      var name = document.getElementById("hub-pay-name");
      var card = document.getElementById("hub-pay-card");
      var exp = document.getElementById("hub-pay-exp");
      var cvc = document.getElementById("hub-pay-cvc");
      var brand = document.getElementById("hub-pay-brand");
      var pay = document.getElementById("hub-pay-go");
      var error = document.getElementById("hub-pay-error");
      var cvvLength = function () { return cardBrand(cardDigits(card.value)) === "Amex" ? 4 : 3; };
      var valid = function () {
        return name.value.trim().length > 1 && luhn(cardDigits(card.value)) && expiryOk(exp.value) && new RegExp("^\\d{" + cvvLength() + "}$").test(cvc.value);
      };
      var paint = function () {
        brand.textContent = cardBrand(cardDigits(card.value));
        pay.disabled = !valid();
        error.textContent = "";
      };
      card.addEventListener("input", function () {
        card.value = cardDigits(card.value).replace(/(\d{4})(?=\d)/g, "$1 ");
        paint();
      });
      card.addEventListener("blur", function () {
        var n = cardDigits(card.value);
        if (n && !luhn(n)) error.textContent = "Check the card number.";
      });
      exp.addEventListener("input", function () {
        var digits = cardDigits(exp.value).slice(0, 4);
        exp.value = digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
        paint();
      });
      exp.addEventListener("blur", function () { if (exp.value && !expiryOk(exp.value)) error.textContent = "Check the expiry date."; });
      cvc.addEventListener("input", function () { cvc.value = cardDigits(cvc.value).slice(0, cvvLength()); paint(); });
      name.addEventListener("input", paint);
      document.getElementById("hub-pay-cancel").onclick = function () { wipe(); closeModal(); };
      document.getElementById("hub-pay-form").onsubmit = function (e) {
        e.preventDefault();
        if (!valid()) return;
        var digits = cardDigits(card.value);
        var cardBrandName = cardBrand(digits) || "Card";
        var last4 = digits.slice(-4);
        digits = "";
        wipe();
        [name, card, exp, cvc].forEach(function (el) { el.disabled = true; });
        finish(pay, cardBrandName, last4);
      };
    }

    function wipe() {
      ["hub-pay-card", "hub-pay-exp", "hub-pay-cvc", "hub-pay-name"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = "";
      });
    }

    async function finish(button, cardBrandName, last4) {
      button.disabled = true;
      button.innerHTML = '<span class="hub-spin"></span>Processing…';
      try {
        await new Promise(function (r) { setTimeout(r, 900); });
        var order = await call("/me/purchase", {
          body: {
            kind: item.kind,
            product: label,
            slug: item.slug || "",
            plan: subscriptionBuy ? item.plan : "",
            unit_price: price.value,
            currency: "EUR",
            card_brand: cardBrandName,
            card_last4: last4,
          },
        });
        var a = access();
        if (order && order.access) {
          (order.access.courses || []).forEach(function (s) { if (a.courses.indexOf(s) < 0) a.courses.push(s); });
          if (order.access.subscription) a.subscription = order.access.subscription;
        } else if (subscriptionBuy) {
          a.subscription = { plan: item.plan, since: new Date().toISOString() };
        } else if (item.slug && a.courses.indexOf(item.slug) < 0) {
          a.courses.push(item.slug);
        }
        if (subscriptionBuy) setSubscription(item.plan);
        saveAccess(a);
        receipt(order, cardBrandName, last4);
      } catch (err) {
        button.disabled = false;
        button.textContent = "Pay " + price.amount;
        var box = document.getElementById("hub-pay-error");
        if (box) box.textContent = (err && err.message) || "The payment could not be completed. Try again.";
        else toast((err && err.message) || "The payment could not be completed.");
      }
    }

    function receipt(order, cardBrandName, last4) {
      var number = (order && order.order_number) || "";
      openModal(
        '<div class="hub-receipt"><div class="hub-check" aria-hidden="true">✓</div>' +
        '<p class="hub-kicker">Payment successful</p><h2>Thank you for your order</h2>' +
        '<p class="hub-lead">' + (subscriptionBuy
          ? "Your " + esc(item.plan) + " subscription is active. Every premium course is now unlocked."
          : esc(label) + " is unlocked. You can start the first lesson now.") + "</p>" +
        '<dl class="hub-dl">' +
        (number ? "<dt>Order number</dt><dd>" + esc(number) + "</dd>" : "") +
        "<dt>" + (subscriptionBuy ? "Plan" : "Course") + "</dt><dd>" + esc(label) + "</dd>" +
        "<dt>Amount</dt><dd>" + esc(price.amount) + (subscriptionBuy && price.value ? " / year" : "") + "</dd>" +
        (last4 ? "<dt>Paid with</dt><dd>" + esc(cardBrandName) + " •••• " + esc(last4) + "</dd>" : "") +
        "<dt>Date</dt><dd>" + esc(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })) + "</dd></dl>" +
        '<p class="hub-seat">A confirmation was sent to your SAP inbox.</p></div>' +
        '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-rc-close">Close</button><button class="hub-btn" type="button" id="hub-rc-go">' + (item.onDone ? (item.slug ? "Start learning" : "Continue") : "Browse premium courses") + "</button></div>"
      );
      document.getElementById("hub-rc-close").onclick = function () { closeModal(); if (item.onDone) item.onDone(false); };
      document.getElementById("hub-rc-go").onclick = function () {
        closeModal();
        if (item.onDone) item.onDone(true);
        else if (!item.slug) location.href = "/learning/courses?access=premium";
      };
    }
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
      ".hub-modal.wide{max-width:760px}",
      ".hub-modal.video{max-width:960px;padding:20px 24px 24px}",
      ".hub-actions .hub-btn.secondary{margin-top:0}",
      ".hub-player-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin:0 0 12px}",
      ".hub-player-head h2{font-size:22px;margin:0}",
      ".hub-x{border:0;background:#f0f2f4;border-radius:50%;width:36px;height:36px;font-size:22px;line-height:1;cursor:pointer;color:#1d2d3e;flex:none}",
      ".hub-player{background:#000;border-radius:12px;overflow:hidden}",
      ".hub-player .video-js{width:100%}",
      ".hub-vdesc{margin-top:14px!important;font-size:15px}",
      ".hub-checkout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:24px;align-items:start}",
      ".hub-summary{background:#f5f6f7;border-radius:12px;padding:18px}",
      ".hub-sum-row{display:flex;justify-content:space-between;gap:12px;margin:0 0 8px;font-size:15px}",
      ".hub-muted{color:#556b82;font-size:13px}",
      ".hub-total{border-top:1px solid #d5dadd;padding-top:12px;margin-top:12px;font-size:17px}",
      ".hub-includes{list-style:none;padding:0;margin:12px 0;font-size:14px}",
      ".hub-includes li{padding:4px 0 4px 22px;position:relative}",
      ".hub-includes li:before,.hub-incl li:before,.hub-learn li:before{content:'✓';position:absolute;left:0;color:#188918;font-weight:700}",
      ".hub-cards{display:flex;gap:6px;margin:0 0 12px}",
      ".hub-cards span{border:1px solid #d5dadd;border-radius:4px;padding:2px 6px;font-size:10px;font-weight:800;letter-spacing:.04em;color:#556b82}",
      ".hub-error{color:#aa0808;font-size:13px;min-height:18px;margin:0}",
      ".hub-secure{color:#556b82;font-size:12px;line-height:1.45;margin:14px 0 0}",
      ".hub-spin{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.5);border-top-color:#fff;border-radius:50%;margin-right:8px;animation:hubspin .8s linear infinite}",
      "@keyframes hubspin{to{transform:rotate(360deg)}}",
      ".hub-receipt{text-align:center}",
      ".hub-check{width:56px;height:56px;border-radius:50%;background:#e8f6ec;color:#188918;font-size:30px;line-height:56px;margin:0 auto 12px}",
      ".hub-dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;text-align:left;background:#f5f6f7;border-radius:12px;padding:16px 18px;margin:0 0 12px;font-size:14px}",
      ".hub-dl dt{color:#556b82}.hub-dl dd{margin:0;font-weight:700;text-align:right}",
      ".hub-plan strong b{float:right;font-weight:700;color:#1d2d3e}",
      ".hub-strip{margin:0 0 28px;background:linear-gradient(135deg,#0a2a52,#0057d2);color:#fff;border-radius:16px;padding:24px;font-family:72,Arial,Helvetica,sans-serif}",
      ".hub-strip .hub-kicker{color:#9fd4ff}",
      ".hub-strip h2,.hub-strip-head p{color:#fff!important}.hub-vlib .hub-strip-head h2{color:#1d2d3e!important}.hub-vlib .hub-strip-head p{color:#3b4d60!important}",
      ".hub-strip-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-end;flex-wrap:wrap;margin:0 0 18px}",
      ".hub-strip-head h2{font-size:26px;font-weight:400;margin:0 0 6px}",
      ".hub-strip-head p{margin:0;max-width:640px;line-height:1.5}",
      ".hub-strip-cta{display:flex;gap:10px;flex-wrap:wrap;align-items:center}",
      ".hub-strip-cta .hub-btn{width:auto;margin:0}",
      ".hub-strip .hub-btn.secondary{background:transparent;color:#fff;border-color:#fff}",
      ".hub-rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(240px,1fr);gap:16px;overflow-x:auto;padding:2px 2px 8px;scroll-snap-type:x mandatory}",
      ".hub-rail .hub-pcard{scroll-snap-align:start}",
      ".hub-pcard a{display:flex;flex-direction:column;height:100%;background:#fff;color:#1d2d3e;border-radius:12px;overflow:hidden;text-decoration:none;box-shadow:0 1px 4px rgba(30,45,60,.12);transition:box-shadow .15s,transform .15s}",
      ".hub-pcard a:hover{box-shadow:0 6px 18px rgba(30,45,60,.18);transform:translateY(-2px)}",
      ".hub-pimg{position:relative;display:block;aspect-ratio:16/9;background:#dfe6ee}",
      ".hub-pimg img{width:100%;height:100%;object-fit:cover;display:block}",
      ".hub-ptag{position:absolute;left:10px;top:10px;background:#ffd94a;color:#1d2d3e;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;border-radius:4px;padding:3px 7px}",
      ".hub-pbody{display:flex;flex-direction:column;gap:6px;padding:14px 16px 16px;flex:1}",
      ".hub-pmeta{font-size:12px;color:#556b82}",
      ".hub-ptitle{font-size:17px;font-weight:700;line-height:1.3}",
      ".hub-pdesc{font-size:14px;color:#3b4d60;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
      ".hub-pfoot{display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:8px}",
      ".hub-pfoot strong{font-size:18px}",
      ".hub-owned{color:#188918;font-size:14px!important}",
      ".hub-rating{color:#b25b00;font-size:13px;font-weight:700}.hub-rating em{color:#556b82;font-style:normal;font-weight:400}",
      ".hub-buy{padding:0;overflow:hidden}",
      ".hub-buy > *:not(.hub-buy-img){margin-left:22px;margin-right:22px}",
      ".hub-buy > .hub-btn{width:calc(100% - 44px)}",
      ".hub-buy > :last-child{margin-bottom:22px}",
      ".hub-buy-img{position:relative;display:block;width:100%;aspect-ratio:16/9;border:0;padding:0;background:#0a2a52;cursor:pointer;margin:0 0 16px}",
      ".hub-buy-img img{width:100%;height:100%;object-fit:cover;display:block;opacity:.85}",
      ".hub-buy-cap{position:absolute;left:0;right:0;bottom:10px;color:#fff;font-weight:700;text-shadow:0 1px 3px rgba(0,0,0,.6)}",
      ".hub-price{font-size:32px;font-weight:700;margin:0 0 4px}",
      ".hub-buy h3{font-size:15px;margin:20px 22px 8px}",
      ".hub-incl,.hub-learn{list-style:none;padding:0!important;font-size:14px}",
      ".hub-incl li,.hub-learn li{position:relative;padding:3px 0 3px 22px;margin:0!important}",
      ".hub-learn{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px}",
      ".hub-lessons{border-top:1px solid #eee}",
      ".hub-unit .hub-lesson{display:flex;align-items:center;gap:12px;padding:11px 16px;font-weight:400;border-top:1px solid #f2f2f2}",
      ".hub-lesson:hover{background:#f5f9ff}",
      ".hub-lesson.locked{color:#6a7d90}",
      ".hub-lesson.done .hub-ltitle{color:#556b82}",
      ".hub-licon{flex:none;width:26px;height:26px;border-radius:50%;background:#eaf3ff;color:#0070f2;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}",
      ".hub-lesson.locked .hub-licon{background:#f0f2f4;color:#8396a8}",
      ".hub-ltitle{flex:1}",
      ".hub-lmeta{display:flex;align-items:center;gap:10px;font-size:13px;color:#556b82;flex:none}",
      ".hub-free{background:#eaf3ff;color:#0070f2;border-radius:10px;padding:1px 8px;font-weight:700;font-size:12px}",
      ".hub-ok{color:#188918;font-weight:700}",
      ".hub-lock{display:inline-flex}",
      ".hub-reading{font-size:15px;line-height:1.6}",
      ".hub-reading h3{font-size:17px;margin:18px 0 6px}",
      ".hub-reading ul{padding-left:20px}",
      ".hub-lesson-actions{border-top:1px solid #eee;padding-top:16px}",
      ".hub-vlib{background:#f5f6f7;font-family:72,Arial,Helvetica,sans-serif;color:#1d2d3e}",
      ".hub-vlib .hub-strip-head h2{font-size:30px}",
      ".hub-chips{display:flex;gap:8px;overflow-x:auto;padding:0 0 12px;margin:0 0 8px}",
      ".hub-chips button{flex:none;border:1px solid #d5dadd;background:#fff;border-radius:16px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;color:#1d2d3e}",
      ".hub-chips button.on{background:#0070f2;border-color:#0070f2;color:#fff}",
      ".hub-vgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}",
      ".hub-vcard{display:flex;flex-direction:column;gap:6px;text-align:left;border:0;background:#fff;border-radius:12px;overflow:hidden;padding:0 0 14px;cursor:pointer;font:inherit;color:#1d2d3e;box-shadow:0 1px 4px rgba(30,45,60,.1)}",
      ".hub-vcard:hover{box-shadow:0 6px 18px rgba(30,45,60,.16)}",
      ".hub-vthumb{position:relative;display:block;aspect-ratio:16/9;background:#0a2a52}",
      ".hub-vthumb img{width:100%;height:100%;object-fit:cover;display:block}",
      ".hub-vplay{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:48px;height:48px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;padding-left:3px;box-sizing:border-box}",
      ".hub-vtopic{font-size:12px;color:#0070f2;font-weight:700;padding:4px 14px 0}",
      ".hub-vtitle{font-size:15px;font-weight:700;line-height:1.35;padding:0 14px}",
      ".hub-vin{align-self:flex-start;margin:0 14px;background:#fff6d6;color:#7a5a00;border-radius:4px;font-size:11px;font-weight:700;padding:2px 6px}",
      ".hub-cross{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;border-top:1px solid #eee;margin-top:14px;padding-top:14px}",
      ".hub-cross a{color:#0070f2;font-weight:700;text-decoration:none}.hub-cross a.hub-btn{color:#fff}",
      ".hub-ml{max-width:1180px;margin:0 auto 32px;padding:0 28px;font-family:72,Arial,Helvetica,sans-serif;color:#1d2d3e;box-sizing:border-box}",
      ".hub-ml .hub-block{margin-top:20px}",
      ".ml-body > .hub-ml{padding:0;max-width:none;margin-bottom:24px}",
      ".hub-plancard{display:flex;justify-content:space-between;gap:20px;align-items:center;flex-wrap:wrap;background:linear-gradient(135deg,#0a2a52,#0057d2);color:#fff;border-radius:16px;padding:22px 26px}",
      ".hub-plancard h3{font-size:22px;font-weight:400;margin:0 0 6px;color:#fff}",
      ".hub-plancard .hub-kicker{color:#9fd4ff}.hub-plancard .hub-seat{color:#e3efff;margin:0;max-width:640px}",
      ".hub-plancard .hub-btn{width:auto;margin:0}.hub-plancard .hub-btn.secondary{background:transparent;color:#fff;border-color:#fff}",
      ".hub-ml-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0 0 12px}",
      ".hub-ml-head h2{margin:0!important}",
      ".hub-ml-head a{color:#0070f2;font-weight:700;text-decoration:none;font-size:14px}",
      ".hub-ml-row{display:flex;align-items:center;gap:16px;padding:12px 0;border-bottom:1px solid #eee;text-decoration:none;color:#1d2d3e}",
      ".hub-ml-row img{width:128px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;flex:none}",
      ".hub-ml-info{display:flex;flex-direction:column;gap:6px;flex:1;min-width:0}",
      ".hub-ml-info .hub-seat{margin:0}.hub-ml-info .hub-progress{display:block;margin:0;max-width:360px}",
      ".hub-vrail{grid-auto-columns:minmax(230px,1fr)}",
      ".hub-table{font-size:14px;overflow-x:auto}",
      ".hub-tr{display:grid;grid-template-columns:1.1fr 2.4fr 1fr .8fr 1fr;gap:12px;padding:10px 0;border-bottom:1px solid #eee;align-items:center;min-width:560px}",
      ".hub-th{color:#556b82;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.04em}",
      "@media(max-width:640px){.hub-ml{padding:0 16px}.hub-ml-row img{width:88px}.hub-ml-row .hub-btn{display:none}.hub-plancard{padding:18px}}",
      "@media(max-width:900px){.hub-layout{grid-template-columns:1fr}.hub-side{position:static}}",
      "@media(max-width:640px){.hub-wrap{padding:16px 16px 48px}.hub-hero{padding:20px 18px 8px}.hub-hero h1{font-size:26px}.hub-panel{padding:8px 18px 22px}" +
        ".hub-modal{padding:20px 18px}.hub-modal.video{padding:14px 12px 18px}.hub-checkout{grid-template-columns:1fr}.hub-learn{grid-template-columns:1fr}" +
        ".hub-strip{padding:18px}.hub-strip-head h2{font-size:22px}.hub-actions{flex-wrap:wrap}.hub-actions .hub-btn{flex:1}.hub-lmeta span:last-child{display:none}.hub-overlay{padding:10px}}",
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
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeModal(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && overlay.classList.contains("open")) closeModal(); });
    document.body.appendChild(overlay);
    return overlay;
  }

  function openModal(html, cls) {
    ensureStyles();
    var overlay = modalShell();
    stopPlayer();
    var modal = document.getElementById("hub-modal");
    modal.className = "hub-modal" + (cls ? " " + cls : "");
    modal.innerHTML = html;
    overlay.classList.add("open");
    return overlay;
  }

  function closeModal() {
    stopPlayer();
    var overlay = document.getElementById("hub-overlay");
    if (overlay) overlay.classList.remove("open");
  }

  var VENDOR = "/captured/training/assets/learning/vendor/";
  var player = null;
  var vjsPromise = null;
  var LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17 9V7a5 5 0 0 0-10 0v2H5v13h14V9h-2zm-8 0V7a3 3 0 0 1 6 0v2H9z"/></svg>';

  function stopPlayer() {
    if (player) {
      try { player.dispose(); } catch (e) {}
      player = null;
    }
  }

  function loadVideoJs() {
    if (window.videojs) return Promise.resolve(window.videojs);
    if (!vjsPromise) {
      vjsPromise = new Promise(function (resolve, reject) {
        var link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = VENDOR + "video-js.min.css";
        document.head.appendChild(link);
        var script = document.createElement("script");
        script.src = VENDOR + "video.min.js";
        script.onload = function () { resolve(window.videojs); };
        script.onerror = function () { vjsPromise = null; reject(new Error("The video player could not load.")); };
        document.head.appendChild(script);
      });
    }
    return vjsPromise;
  }

  var videosPromise = null;
  function videoLibrary() {
    if (!videosPromise) {
      videosPromise = fetch("/captured/training/assets/learning/hub-videos.json")
        .then(function (r) { if (!r.ok) throw new Error("videos"); return r.json(); })
        .catch(function () { videosPromise = null; return []; });
    }
    return videosPromise;
  }

  function playVideo(video, opts) {
    opts = opts || {};
    openModal(
      '<div class="hub-player-head"><div><p class="hub-kicker">' + esc(opts.kicker || video.topicLabel || "Video") + "</p><h2>" + esc(opts.title || video.title) + "</h2></div>" +
      '<button type="button" class="hub-x" id="hub-player-close" aria-label="Close">×</button></div>' +
      '<div class="hub-player"><video id="hub-vjs" class="video-js vjs-big-play-centered" controls playsinline preload="auto"' +
      (video.poster ? ' poster="' + esc(video.poster) + '"' : "") + "></video></div>" +
      (opts.body || (video.description ? '<p class="hub-lead hub-vdesc">' + esc(video.description) + "</p>" : "")) +
      (opts.footer || ""),
      "video"
    );
    document.getElementById("hub-player-close").onclick = closeModal;
    if (opts.bind) opts.bind();
    loadVideoJs().then(function (videojs) {
      var el = document.getElementById("hub-vjs");
      if (!el) return;
      player = videojs(el, {
        fluid: true,
        aspectRatio: "16:9",
        playbackRates: [0.75, 1, 1.25, 1.5, 2],
        html5: { vhs: { overrideNative: !(videojs.browser && videojs.browser.IS_SAFARI) } },
      });
      player.src({ src: video.source, type: "application/x-mpegURL" });
      player.on("ended", function () { if (opts.onEnded) opts.onEnded(); });
      player.ready(function () {
        var p = player.play();
        if (p && p.catch) p.catch(function () {});
      });
    }).catch(function (err) { toast(err.message); });
  }

  function lessonCount(course) {
    return (course.modules || []).reduce(function (n, m) { return n + m.lessons.length; }, 0);
  }

  function premiumCard(course) {
    var owned = hasAccess(course);
    var tag = owned ? (subscribed() ? "Included" : "Purchased") : money(course.price);
    return '<div class="hub-card hub-pcard"><a href="/learning/courses/' + esc(course.slug) + '">' +
      '<span class="hub-pimg">' + (course.poster ? '<img loading="lazy" alt="" src="' + esc(course.poster) + '">' : "") +
      '<span class="hub-ptag">Premium</span></span>' +
      '<span class="hub-pbody"><span class="hub-pmeta">' + esc([course.level, course.hours ? course.hours + " hr" : "", lessonCount(course) + " lessons"].filter(Boolean).join(" · ")) + "</span>" +
      '<span class="hub-ptitle">' + esc(course.title) + "</span>" +
      '<span class="hub-pdesc">' + esc(course.description) + "</span>" +
      '<span class="hub-pfoot"><span class="hub-rating">★ ' + esc(course.rating || "4.6") + " <em>(" + Number(course.learners || 0).toLocaleString("en-US") + ")</em></span>" +
      '<strong class="' + (owned ? "hub-owned" : "") + '">' + esc(tag) + "</strong></span></span></a></div>";
  }

  var catalogPromise = null;
  function catalog() {
    if (!catalogPromise) {
      var base = "/captured/training/assets/learning/";
      catalogPromise = Promise.all([
        fetch(base + "hub-courses.json").then(function (r) {
          if (!r.ok) throw new Error("catalog");
          return r.json();
        }),
        fetch(base + "hub-premium.json").then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      ]).then(function (res) { return res[1].concat(res[0]); });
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
    if (course.premium) return premiumCard(course);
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
    if (!course.premium && !enrolledByTitle[key] && seatsUsed() >= ENROLL_LIMIT) {
      throw new Error("You can have 3 courses in progress. Complete or remove one before adding another.");
    }
    var row = await call("/me/learnings", { method: "POST", body: { title: course.title, kind: course.type === "Learning Journey" ? "journey" : "course" } });
    await call("/me/saved", { method: "POST", body: { title: course.title, url: "/learning/courses/" + course.slug } });
    enrolledByTitle[key] = row;
    if (!progressMap[course.slug]) {
      await saveProgress(course.slug, { done: [], total: course.modules ? lessonCount(course) : 8, title: course.title, lastUnit: 0 });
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
    try { await syncAccess(); } catch (e) {}
    var premium = courses.filter(function (c) { return c.premium; });
    var strip = document.createElement("section");
    strip.className = "hub-strip";
    function paintStrip() {
      strip.innerHTML = '<div class="hub-strip-head"><div><p class="hub-kicker">SAP Learning Hub premium</p>' +
        "<h2>Professional programs with expert video lessons</h2>" +
        "<p>Buy a single program, or subscribe to SAP Learning Hub to unlock all " + premium.length + " programs, live sessions, practice systems and certification attempts.</p></div>" +
        '<div class="hub-strip-cta">' + (subscribed()
          ? '<span class="hub-badge">Subscription active</span>'
          : '<button class="hub-btn" type="button" id="hub-strip-sub">Subscribe · €249/year</button>') +
        '<button class="hub-btn secondary" type="button" id="hub-strip-all">View all premium</button></div></div>' +
        '<div class="hub-rail">' + premium.slice(0, 8).map(premiumCard).join("") + "</div>";
    }
    if (premium.length) {
      paintStrip();
      grid.parentNode.insertBefore(strip, grid);
    }
    var toolbar = document.createElement("div");
    toolbar.className = "hub-toolbar";
    toolbar.innerHTML = '<input id="hub-q" type="search" placeholder="Search courses" aria-label="Search courses">' +
      '<select id="hub-level" aria-label="Level"><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>' +
      '<select id="hub-type" aria-label="Type"><option value="">All types</option><option>Course</option><option>Learning Journey</option></select>' +
      '<select id="hub-access" aria-label="Access"><option value="">Free and premium</option><option value="free">Free courses</option><option value="premium">Premium courses</option></select>' +
      '<label class="hub-mini" style="position:static"><input type="checkbox" id="hub-mine"> My courses</label>';
    grid.parentNode.insertBefore(toolbar, grid);
    var params = new URLSearchParams(location.search);
    if (params.get("access") === "premium" || params.get("access") === "free") toolbar.querySelector("#hub-access").value = params.get("access");
    if (params.get("q")) toolbar.querySelector("#hub-q").value = params.get("q");
    strip.addEventListener("click", function (e) {
      if (e.target.closest("#hub-strip-sub")) subscribeModal(function () { paintStrip(); render(); });
      if (e.target.closest("#hub-strip-all")) {
        toolbar.querySelector("#hub-access").value = "premium";
        shown = PAGE;
        render();
        toolbar.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    var shown = PAGE;
    function render() {
      var q = toolbar.querySelector("#hub-q").value.trim().toLowerCase();
      var level = toolbar.querySelector("#hub-level").value;
      var type = toolbar.querySelector("#hub-type").value;
      var onlyMine = toolbar.querySelector("#hub-mine").checked;
      var accessFilter = toolbar.querySelector("#hub-access").value;
      var filtered = courses.filter(function (c) {
        if (onlyMine && !enrolledByTitle[normTitle(c.title)]) return false;
        if (level && c.level !== level) return false;
        if (type && c.type !== type) return false;
        if (accessFilter === "premium" && !c.premium) return false;
        if (accessFilter === "free" && c.premium) return false;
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
    if (course.premium) { mountPremium(root, course, courses); return; }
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

  async function mountPremium(root, course, courses) {
    var flat = [];
    course.modules.forEach(function (m, mi) {
      m.lessons.forEach(function (l) { flat.push({ module: mi, lesson: l, index: flat.length }); });
    });
    var videos = {};
    (await videoLibrary()).forEach(function (v) { videos[v.id] = v; });
    var done = [];
    var enrolled = null;
    var openModule = 0;
    var tab = "overview";
    document.title = course.title + " | SAP Learning";

    function totalMinutes() { return flat.reduce(function (n, x) { return n + (x.lesson.minutes || 0); }, 0); }
    function duration(min) { var h = Math.floor(min / 60), m = min % 60; return (h ? h + " h " : "") + (m ? m + " min" : ""); }
    function unlocked(i) { return i === 0 || hasAccess(course); }
    function nextIndex() { for (var i = 0; i < flat.length; i++) if (done.indexOf(i) < 0) return i; return -1; }
    function pct() { return flat.length ? Math.round(done.length / flat.length * 100) : 0; }
    function count(type) { return flat.filter(function (x) { return x.lesson.type === type; }).length; }
    function goals() {
      return (course.objectives || "").split(/(?<=\.)\s+/).map(function (t) { return t.trim(); }).filter(function (t) { return t.length > 20; });
    }

    function buy() {
      paymentPopup(course.title, {
        kind: "course", product: course.title, slug: course.slug, value: course.price, lessons: flat.length,
        onDone: function (go) { paint(); if (go) openLesson(Math.max(nextIndex(), 0)); },
      });
    }
    function subscribe() {
      subscribeModal(function (go) { paint(); if (go) openLesson(Math.max(nextIndex(), 0)); });
    }

    function lockedModal(i) {
      openModal(
        '<p class="hub-kicker">' + LOCK + " Premium lesson</p><h2>" + esc(flat[i].lesson.title) + "</h2>" +
        '<p class="hub-lead">This lesson is part of <strong>' + esc(course.title) + "</strong>. Buy the course for " + esc(money(course.price)) +
        ", or subscribe to SAP Learning Hub to unlock every premium course.</p>" +
        '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-lk-sub">Subscribe</button><button class="hub-btn" type="button" id="hub-lk-buy">Buy now · ' + esc(money(course.price)) + "</button></div>"
      );
      document.getElementById("hub-lk-buy").onclick = buy;
      document.getElementById("hub-lk-sub").onclick = subscribe;
    }

    function footer(i) {
      var owned = hasAccess(course);
      var finished = done.indexOf(i) >= 0;
      return '<div class="hub-actions hub-lesson-actions">' +
        (i > 0 ? '<button class="hub-btn secondary" type="button" id="hub-l-prev">Previous</button>' : "") +
        (owned
          ? '<button class="hub-btn" type="button" id="hub-l-done">' + (i === flat.length - 1 ? (finished ? "Close" : "Complete course") : (finished ? "Next lesson" : "Mark complete and continue")) + "</button>"
          : '<button class="hub-btn" type="button" id="hub-l-buy">Unlock full course · ' + esc(money(course.price)) + "</button>") +
        "</div>";
    }
    function bindFooter(i) {
      var prev = document.getElementById("hub-l-prev");
      if (prev) prev.onclick = function () { openLesson(i - 1); };
      var next = document.getElementById("hub-l-done");
      if (next) next.onclick = function () { complete(i); };
      var unlock = document.getElementById("hub-l-buy");
      if (unlock) unlock.onclick = buy;
    }
    function kicker(i) {
      return course.modules[flat[i].module].title + " · Lesson " + (i + 1) + " of " + flat.length;
    }

    function openLesson(i) {
      if (i < 0 || i >= flat.length) return;
      if (!unlocked(i)) { lockedModal(i); return; }
      var lesson = flat[i].lesson;
      var video = lesson.type === "video" && videos[lesson.video];
      if (video) {
        playVideo(video, {
          kicker: kicker(i),
          title: lesson.title,
          footer: footer(i),
          bind: function () { bindFooter(i); },
          onEnded: function () { if (hasAccess(course) && done.indexOf(i) < 0) mark(i, true); },
        });
        return;
      }
      if (lesson.type === "quiz") { quiz(i); return; }
      var points = goals();
      var mod = course.modules[flat[i].module].title.replace(/^\d+\.\s*/, "");
      openModal(
        '<p class="hub-kicker">' + esc(kicker(i)) + "</p><h2>" + esc(lesson.title) + "</h2>" +
        '<div class="hub-reading"><p>This reading summarizes the <strong>' + esc(mod.toLowerCase()) + "</strong> module of " + esc(course.title) +
        ". Use it to review the ideas from the videos before you continue.</p>" +
        "<h3>Key takeaways</h3><ul>" + points.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul>" +
        "<h3>Apply it</h3><p>Think of one business process in your organization that uses " + esc(course.product || "SAP solutions") +
        ". Write down where the capabilities shown in this module would remove manual steps, and who would benefit first.</p>" +
        '<p class="hub-seat">Estimated reading time: ' + esc(lesson.minutes || 10) + " min</p></div>" + footer(i),
        "wide"
      );
      bindFooter(i);
    }

    function quiz(i) {
      var questions = [
        { q: "Which solution area does this module focus on?", options: [course.product || "SAP solutions", "Consumer video games", "Office printing"], answer: 0 },
        { q: "What is the best next step after a module?", options: ["Apply what you learned in a guided scenario", "Skip the remaining lessons", "Uninstall the system"], answer: 0 },
        { q: "Where is your progress saved?", options: ["In My Learning, on your SAP account", "Nowhere", "Only on a printed certificate"], answer: 0 },
      ];
      openModal(
        '<p class="hub-kicker">' + esc(kicker(i)) + "</p><h2>" + esc(flat[i].lesson.title) + "</h2>" +
        '<p class="hub-lead">Answer at least 2 of 3 questions correctly to complete this lesson.</p>' +
        questions.map(function (item, qi) {
          return '<div class="hub-q"><strong>' + (qi + 1) + ". " + esc(item.q) + "</strong>" +
            item.options.map(function (opt, oi) { return '<label><input type="radio" name="hub-q' + qi + '" value="' + oi + '"> ' + esc(opt) + "</label>"; }).join("") + "</div>";
        }).join("") +
        '<p class="hub-error" id="hub-quiz-msg" role="status"></p>' +
        '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-quiz-close">Close</button><button class="hub-btn" type="button" id="hub-quiz-go">Submit answers</button></div>',
        "wide"
      );
      document.getElementById("hub-quiz-close").onclick = closeModal;
      document.getElementById("hub-quiz-go").onclick = function () {
        var right = 0, answered = 0;
        questions.forEach(function (item, qi) {
          var picked = document.querySelector('input[name="hub-q' + qi + '"]:checked');
          if (picked) { answered++; if (Number(picked.value) === item.answer) right++; }
        });
        var msg = document.getElementById("hub-quiz-msg");
        if (answered < questions.length) { msg.textContent = "Answer every question."; return; }
        if (right < 2) { msg.textContent = "You got " + right + " of 3. Review the module and try again."; return; }
        toast("Passed: " + right + " of 3 correct.");
        complete(i);
      };
    }

    async function mark(i, quiet) {
      if (done.indexOf(i) < 0) done = done.concat([i]).sort(function (a, b) { return a - b; });
      try {
        if (!enrolled) enrolled = await addCourse(course);
        var nxt = nextIndex();
        await saveProgress(course.slug, { done: done, total: flat.length, title: course.title, lastUnit: nxt < 0 ? flat.length - 1 : nxt });
        if (nxt < 0 && enrolled && enrolled.status !== "completed") {
          enrolled = await call("/me/learnings/" + enrolled.id, { method: "PATCH", body: { status: "completed" } });
          enrolledByTitle[normTitle(course.title)] = enrolled;
        }
      } catch (err) { if (!quiet && err.message) toast(err.message); }
      paint();
    }

    async function complete(i) {
      if (!hasAccess(course)) { buy(); return; }
      await mark(i);
      if (i + 1 < flat.length) openLesson(i + 1);
      else { closeModal(); toast(nextIndex() < 0 ? "Course completed. Well done!" : "Saved."); }
    }

    function paint() {
      var owned = hasAccess(course);
      var nxt = nextIndex();
      var p = pct();
      var meta = [course.level, course.code, duration(totalMinutes()), flat.length + " lessons", "★ " + (course.rating || "4.6") + " (" + Number(course.learners || 0).toLocaleString("en-US") + " learners)"];
      var side = owned
        ? '<span class="hub-badge">' + (subscribed() ? "Included in your subscription" : "Purchased") + "</span>" +
          '<h2 style="margin-top:12px">' + (p === 100 ? "Completed" : p ? "In progress" : "Ready to start") + "</h2>" +
          '<div class="hub-progress" aria-hidden="true"><span style="width:' + p + '%"></span></div>' +
          "<p>" + done.length + " of " + flat.length + " lessons · " + p + "% complete</p>" +
          (nxt >= 0 ? "<p>Next: " + esc(flat[nxt].lesson.title) + "</p>" : "") +
          '<button class="hub-btn" type="button" id="hub-p-go">' + (nxt < 0 ? "Review course" : done.length ? "Continue learning" : "Start course") + "</button>"
        : '<div class="hub-price">' + esc(money(course.price)) + "</div><p>One-time purchase · lifetime access</p>" +
          '<button class="hub-btn" type="button" id="hub-p-buy">Buy now</button>' +
          '<button class="hub-btn secondary" type="button" id="hub-p-sub">Subscribe to SAP Learning Hub</button>' +
          '<p class="hub-seat" style="margin-top:12px">Or get this course and every other premium course with an SAP Learning Hub subscription from €249 per year.</p>';
      var related = courses.filter(function (c) { return c.premium && c.slug !== course.slug; });
      related.sort(function (a, b) { return (b.category === course.category) - (a.category === course.category); });
      root.innerHTML =
        '<div class="hub-wrap"><p class="hub-crumbs"><a href="/learning">Home</a> / <a href="/learning/courses">Courses</a> / <a href="/learning/courses?access=premium">Premium</a> / ' + esc(course.title) + "</p>" +
        '<div class="hub-layout"><div><div class="hub-hero"><p class="hub-kicker">Premium course · ' + esc(course.product || "SAP") + "</p><h1>" + esc(course.title) + "</h1>" +
        '<p class="hub-lead" style="font-size:18px">' + esc(course.description) + "</p>" +
        '<ul class="hub-meta">' + meta.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>" +
        '<p class="hub-seat">Created by ' + esc(course.instructor || "SAP Learning experts") + " · English · Updated " + esc(new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })) + "</p>" +
        '<div class="hub-tabs"><button type="button" data-tab="overview">Overview</button><button type="button" data-tab="content">Course content</button></div></div>' +
        '<div class="hub-panel" id="hub-panel"></div></div>' +
        '<aside class="hub-side hub-buy"><button type="button" class="hub-buy-img" data-lesson="0" aria-label="Preview this course">' +
        (course.poster ? '<img alt="" src="' + esc(course.poster) + '">' : "") + '<span class="hub-vplay">▶</span><span class="hub-buy-cap">Preview this course</span></button>' +
        side +
        "<h3>This course includes</h3><ul class=\"hub-incl\">" +
        "<li>" + count("video") + " expert video lessons</li><li>" + count("reading") + " readings</li><li>" + count("quiz") + " knowledge checks</li>" +
        "<li>Record of completion in My Learning</li><li>Access on desktop and mobile</li></ul></aside></div>" +
        '<section class="hub-block"><h2>More premium courses</h2><p class="hub-seat">Included with an SAP Learning Hub subscription.</p>' +
        '<div class="hub-rail">' + related.slice(0, 4).map(premiumCard).join("") + "</div></section></div>";

      var panel = document.getElementById("hub-panel");
      function show(next) {
        tab = next;
        root.querySelectorAll(".hub-tabs button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === tab); });
        if (tab === "content") {
          panel.innerHTML = "<h2>Course content</h2><p class=\"hub-seat\">" + course.modules.length + " modules · " + flat.length + " lessons · " + duration(totalMinutes()) + " total" +
            (owned ? "" : " · The first lesson is a free preview") + "</p>" +
            course.modules.map(function (m, mi) {
              var items = flat.filter(function (x) { return x.module === mi; });
              var finished = items.filter(function (x) { return done.indexOf(x.index) >= 0; }).length;
              var mins = items.reduce(function (n, x) { return n + (x.lesson.minutes || 0); }, 0);
              return '<div class="hub-unit' + (openModule === mi ? " current" : "") + '"><button type="button" data-module="' + mi + '"><span>' + esc(m.title) + "</span>" +
                '<span class="hub-seat" style="margin:0">' + (owned ? finished + "/" : "") + items.length + " lessons · " + duration(mins) + " " + (openModule === mi ? "−" : "+") + "</span></button>" +
                (openModule === mi ? '<div class="hub-lessons">' + items.map(function (x) {
                  var free = x.index === 0 && !owned;
                  var isDone = done.indexOf(x.index) >= 0;
                  var icon = x.lesson.type === "video" ? "▶" : x.lesson.type === "quiz" ? "?" : "≡";
                  var right = isDone ? '<span class="hub-ok">✓</span>' : free ? '<span class="hub-free">Preview</span>' : unlocked(x.index) ? "" : '<span class="hub-lock">' + LOCK + "</span>";
                  return '<button type="button" class="hub-lesson' + (unlocked(x.index) ? "" : " locked") + (isDone ? " done" : "") + '" data-lesson="' + x.index + '">' +
                    '<span class="hub-licon">' + icon + '</span><span class="hub-ltitle">' + esc(x.lesson.title) + '</span><span class="hub-lmeta">' + right + "<span>" + esc(x.lesson.minutes || 5) + " min</span></span></button>";
                }).join("") + "</div>" : "") + "</div>";
            }).join("");
        } else {
          panel.innerHTML = "<h2>What you'll learn</h2><ul class=\"hub-learn\">" + goals().map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul>" +
            "<h2>About this course</h2><p>" + esc(course.description) + " The course combines short expert videos from SAP with readings and knowledge checks, organized into " +
            course.modules.length + " modules you can finish at your own pace.</p>" +
            "<h2>Who this course is for</h2><ul><li>Business and IT professionals working with " + esc(course.product || "SAP solutions") + "</li><li>Consultants and partners preparing customer projects</li><li>Anyone preparing for related SAP Certification exams</li></ul>" +
            "<h2>Requirements</h2><p>Basic familiarity with business processes. No SAP system access is needed.</p>";
        }
      }
      show(tab);
      root.onclick = function (e) {
        var t = e.target.closest ? e.target : e.target.parentNode;
        var tabBtn = t.closest("[data-tab]");
        if (tabBtn) { show(tabBtn.getAttribute("data-tab")); return; }
        var modBtn = t.closest("[data-module]");
        if (modBtn) { var mi = Number(modBtn.getAttribute("data-module")); openModule = openModule === mi ? -1 : mi; show("content"); return; }
        var lessonBtn = t.closest("[data-lesson]");
        if (lessonBtn) { openLesson(Number(lessonBtn.getAttribute("data-lesson"))); return; }
        if (t.closest("#hub-p-buy")) { buy(); return; }
        if (t.closest("#hub-p-sub")) { subscribe(); return; }
        if (t.closest("#hub-p-go")) {
          var n = nextIndex();
          openModule = flat[Math.max(n, 0)].module;
          show("content");
          openLesson(Math.max(n, 0));
        }
      };
    }

    paint();
    if (readSession()) {
      try {
        await loadLearningState();
        await syncAccess();
        enrolled = enrolledByTitle[normTitle(course.title)] || null;
        var saved = progressFor(course);
        done = ((saved && saved.done) || []).map(Number).filter(function (n, i, all) { return n >= 0 && n < flat.length && all.indexOf(n) === i; });
        if (done.length) { var nx = nextIndex(); openModule = flat[Math.max(nx, 0)].module; }
      } catch (e) {}
      paint();
    }
  }

  /* Video library on /learning/videos: search, topic filter and an in-page player. */
  async function mountVideos() {
    if (location.pathname.replace(/\/$/, "") !== "/learning/videos") return;
    var grid = document.querySelector(".Grid_gridWrapper__zbeq0");
    var anchor = grid ? grid.closest("section") || grid.parentNode : document.querySelector("main");
    if (!anchor) return;
    ensureStyles();
    var list = await videoLibrary();
    if (!list.length) return;
    var courses = [];
    try { courses = await catalog(); } catch (e) {}
    var courseFor = {};
    courses.forEach(function (c) {
      (c.modules || []).forEach(function (m) { m.lessons.forEach(function (l) { if (l.video && !courseFor[l.video]) courseFor[l.video] = c; }); });
    });
    var topics = {};
    list.forEach(function (v) { topics[v.topic] = topics[v.topic] || { label: v.topicLabel, n: 0 }; topics[v.topic].n++; });
    var keys = Object.keys(topics).sort(function (a, b) { return topics[b].n - topics[a].n; });
    var box = document.createElement("section");
    box.className = "hub-vlib";
    box.innerHTML = '<div class="hub-wrap" style="padding-bottom:24px"><div class="hub-strip-head"><div><p class="hub-kicker">Video library</p><h2>Watch SAP expert videos</h2>' +
      "<p>" + list.length + " product demos, solution overviews and customer stories. Free to watch, right here.</p></div></div>" +
      '<div class="hub-toolbar"><input id="hub-vq" type="search" placeholder="Search videos" aria-label="Search videos">' +
      '<select id="hub-vsort" aria-label="Sort"><option value="">Most relevant</option><option value="az">Title A–Z</option></select></div>' +
      '<div class="hub-chips" role="group" aria-label="Topics"><button type="button" class="on" data-topic="">All (' + list.length + ")</button>" +
      keys.map(function (k) { return '<button type="button" data-topic="' + esc(k) + '">' + esc(topics[k].label) + " (" + topics[k].n + ")</button>"; }).join("") + "</div>" +
      '<div class="hub-vgrid" id="hub-vgrid"></div><div class="hub-more" id="hub-vmore"></div></div>';
    anchor.parentNode.insertBefore(box, anchor);
    var topic = "";
    var shown = 12;
    var q = new URLSearchParams(location.search).get("q");
    if (q) box.querySelector("#hub-vq").value = q;
    function render() {
      var term = box.querySelector("#hub-vq").value.trim().toLowerCase();
      var rows = list.filter(function (v) {
        if (topic && v.topic !== topic) return false;
        return !term || (v.title + " " + v.description + " " + v.topicLabel).toLowerCase().indexOf(term) >= 0;
      });
      if (box.querySelector("#hub-vsort").value === "az") rows = rows.slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
      box.querySelector("#hub-vgrid").innerHTML = rows.slice(0, shown).map(function (v) {
        return '<button type="button" class="hub-vcard" data-vid="' + esc(v.id) + '"><span class="hub-vthumb">' +
          (v.poster ? '<img loading="lazy" alt="" src="' + esc(v.poster) + '">' : "") + '<span class="hub-vplay">▶</span></span>' +
          '<span class="hub-vtopic">' + esc(v.topicLabel) + '</span><span class="hub-vtitle">' + esc(v.title) + "</span>" +
          (courseFor[v.id] ? '<span class="hub-vin">In premium course</span>' : "") + "</button>";
      }).join("") || '<p class="hub-seat">No videos match that search.</p>';
      box.querySelector("#hub-vmore").innerHTML = rows.length > shown
        ? '<button class="hub-btn" style="width:auto" type="button" id="hub-vshow">Show more (' + Math.min(shown, rows.length) + " of " + rows.length + ")</button>"
        : '<p class="hub-seat">' + rows.length + " videos</p>";
    }
    box.addEventListener("input", function () { shown = 12; render(); });
    box.addEventListener("click", function (e) {
      var chip = e.target.closest("[data-topic]");
      if (chip) {
        topic = chip.getAttribute("data-topic");
        box.querySelectorAll("[data-topic]").forEach(function (b) { b.classList.toggle("on", b === chip); });
        shown = 12;
        render();
        return;
      }
      if (e.target.closest("#hub-vshow")) { shown += 12; render(); return; }
      var cardEl = e.target.closest("[data-vid]");
      if (!cardEl) return;
      var v = list.find(function (x) { return x.id === cardEl.getAttribute("data-vid"); });
      if (!v) return;
      var c = courseFor[v.id];
      playVideo(v, {
        footer: c ? '<div class="hub-cross"><div><p class="hub-kicker">Part of a premium course</p><a href="/learning/courses/' + esc(c.slug) + '">' + esc(c.title) + "</a></div>" +
          '<a class="hub-btn" style="width:auto" href="/learning/courses/' + esc(c.slug) + '">' + (hasAccess(c) ? "Continue course" : "View course · " + esc(money(c.price))) + "</a></div>" : "",
      });
    });
    render();
  }

  /* My Learning: plan, premium courses, videos and order history. */
  async function mountMyLearning() {
    if (location.pathname.replace(/\/$/, "") !== "/learning/my-learning") return;
    ensureStyles();
    var heading = Array.prototype.find.call(document.querySelectorAll("h2"), function (h) { return /Enrolled courses/i.test(h.textContent); });
    var anchor = heading ? (heading.closest("section") || heading.parentNode) : document.querySelector("main");
    if (!anchor || document.getElementById("hub-ml")) return;
    var box = document.createElement("section");
    box.id = "hub-ml";
    box.className = "hub-ml";
    if (heading) anchor.parentNode.insertBefore(box, anchor);
    else anchor.insertBefore(box, anchor.firstChild);

    var courses = [];
    try { courses = await catalog(); } catch (e) {}
    var premium = courses.filter(function (c) { return c.premium; });
    var videos = await videoLibrary();
    var signedIn = !!readSession();
    var orders = [];
    if (signedIn) {
      try {
        await loadLearningState();
        await syncAccess();
      } catch (e) {}
      orders = ((await call("/me/orders", { quiet: true })) || []).filter(function (o) {
        return (o.items || []).some(function (it) { return it.plan === "Course" || /Learning Hub/i.test(it.product + " " + it.plan); });
      });
    }

    function date(value) {
      if (!value) return "";
      var d = new Date(value);
      return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    }

    function paint() {
      var a = access();
      var sub = signedIn && a.subscription && !/student/i.test(a.subscription.plan) ? a.subscription : null;
      var mine = premium.filter(function (c) { return hasAccess(c); });
      var plan = sub
        ? '<div class="hub-plancard on"><div><p class="hub-kicker">Your subscription</p><h3>' + esc(sub.plan) + "</h3>" +
          '<p class="hub-seat">Active' + (sub.since ? " since " + esc(date(sub.since)) : "") + (sub.renews ? " · Renews " + esc(date(sub.renews)) : "") +
          " · " + (/professional/i.test(sub.plan) ? 6 : 4) + " certification attempts · All " + premium.length + " premium courses</p></div>" +
          '<a class="hub-btn secondary" href="/learning/my-learning/subscription">Manage subscription</a></div>'
        : '<div class="hub-plancard"><div><p class="hub-kicker">Your plan</p><h3>' + (signedIn ? "Free learning" : "Sign in to see your plan") + "</h3>" +
          '<p class="hub-seat">Upgrade to SAP Learning Hub to unlock every premium course, expert video lessons, live sessions and certification attempts.</p></div>' +
          '<div class="hub-strip-cta">' + (signedIn ? "" : '<a class="hub-btn secondary" href="/login?next=' + encodeURIComponent(location.pathname) + '">Sign in</a>') +
          '<button class="hub-btn" type="button" id="hub-ml-sub">Subscribe · from €249/year</button></div></div>';

      var myCourses = mine.length
        ? '<div class="hub-ml-list">' + mine.map(function (c) {
            var prog = progressFor(c);
            var total = lessonCount(c);
            var n = prog && prog.done ? prog.done.length : 0;
            var p = total ? Math.round(n / total * 100) : 0;
            return '<a class="hub-ml-row" href="/learning/courses/' + esc(c.slug) + '">' +
              (c.poster ? '<img alt="" loading="lazy" src="' + esc(c.poster) + '">' : "") +
              '<span class="hub-ml-info"><span class="hub-ptitle">' + esc(c.title) + "</span>" +
              '<span class="hub-seat">' + n + " of " + total + " lessons · " + p + "% complete · " + (sub ? "Included in subscription" : "Purchased") + "</span>" +
              '<span class="hub-progress"><span style="width:' + p + '%"></span></span></span>' +
              '<span class="hub-btn" style="width:auto">' + (p === 100 ? "Review" : n ? "Continue" : "Start") + "</span></a>";
          }).join("") + "</div>"
        : '<p class="hub-seat">' + (signedIn ? "You haven't bought a premium course yet. Pick one below, or subscribe to unlock them all." : "Sign in to see the premium courses you bought.") + "</p>" +
          '<div class="hub-rail">' + premium.slice(0, 6).map(premiumCard).join("") + "</div>";

      var orderRows = signedIn
        ? (orders.length
          ? '<div class="hub-table" role="table"><div class="hub-tr hub-th" role="row"><span>Order</span><span>Item</span><span>Date</span><span>Total</span><span>Status</span></div>' +
            orders.map(function (o) {
              var item = (o.items || [])[0] || {};
              return '<div class="hub-tr" role="row"><span>' + esc(o.order_number) + "</span><span>" + esc(item.product || "") + "</span><span>" + esc(date(o.created_at)) +
                "</span><span>" + esc(money(o.total)) + '</span><span><span class="hub-badge">' + esc(o.status || "Completed") + "</span></span></div>";
            }).join("") + "</div>"
          : '<p class="hub-seat">No Learning Hub orders yet.</p>')
        : '<p class="hub-seat">Sign in to see your orders and receipts.</p>';

      var picks = videos.slice(0, 8);
      box.innerHTML =
        plan +
        '<div class="hub-block"><div class="hub-ml-head"><h2>My premium courses</h2><a href="/learning/courses?access=premium">Browse premium courses</a></div>' + myCourses + "</div>" +
        '<div class="hub-block"><div class="hub-ml-head"><h2>Videos for you</h2><a href="/learning/videos">Open video library (' + videos.length + ")</a></div>" +
        '<div class="hub-rail hub-vrail">' + picks.map(function (v) {
          return '<button type="button" class="hub-vcard" data-vid="' + esc(v.id) + '"><span class="hub-vthumb">' +
            (v.poster ? '<img loading="lazy" alt="" src="' + esc(v.poster) + '">' : "") + '<span class="hub-vplay">▶</span></span>' +
            '<span class="hub-vtopic">' + esc(v.topicLabel) + '</span><span class="hub-vtitle">' + esc(v.title) + "</span></button>";
        }).join("") + "</div></div>" +
        '<div class="hub-block"><div class="hub-ml-head"><h2>Orders and receipts</h2></div>' + orderRows + "</div>";
    }

    box.addEventListener("click", function (e) {
      if (e.target.closest("#hub-ml-sub")) { subscribeModal(function () { paint(); }); return; }
      var v = e.target.closest("[data-vid]");
      if (v) {
        var video = videos.find(function (x) { return x.id === v.getAttribute("data-vid"); });
        if (video) playVideo(video);
      }
    });
    paint();
  }

  function certTitle() {
    var h1 = document.querySelector("h1");
    return h1 ? h1.textContent.trim() : document.title.replace(/\s*\|.*$/, "");
  }

  function subscribeModal(onDone, intro) {
    openModal(
      '<p class="hub-kicker">SAP Learning Hub</p><h2>Choose your subscription</h2>' +
      '<p class="hub-lead">' + esc(intro || "One subscription unlocks every premium course and video lesson, plus live sessions, practice systems and SAP Certification exam attempts.") + "</p>" +
      '<label class="hub-plan"><input type="radio" name="hub-plan" value="SAP Learning Hub" checked> <strong>SAP Learning Hub <b>€249 / year</b></strong><span>All premium courses and video lessons, live sessions, and 4 certification attempts.</span></label>' +
      '<label class="hub-plan"><input type="radio" name="hub-plan" value="SAP Learning Hub, professional edition"> <strong>Professional edition <b>€1,200 / year</b></strong><span>Everything in SAP Learning Hub, plus 6 certification attempts, cloud practice systems and expert-led sessions.</span></label>' +
      '<div class="hub-actions"><button class="hub-btn secondary" type="button" id="hub-sub-cancel">Cancel</button><button class="hub-btn" type="button" id="hub-sub-go">Continue to payment</button></div>'
    );
    document.getElementById("hub-sub-cancel").onclick = closeModal;
    document.getElementById("hub-sub-go").onclick = function () {
      var picked = document.querySelector('input[name="hub-plan"]:checked');
      var plan = picked ? picked.value : "SAP Learning Hub";
      paymentPopup(plan, { kind: "subscription", product: plan, plan: plan, value: planValue(plan), onDone: onDone });
    };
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
      subscribeModal(function (go) { if (go) assessmentModal(title); });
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
      paymentPopup(plan, { kind: "subscription", product: plan, plan: plan, value: planValue(plan) });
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
    mountVideos();
    mountMyLearning();
    bindCertification();
    bindSubscriptions();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
