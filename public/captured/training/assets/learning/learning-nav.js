(function () {
  if (document.documentElement.dataset.learningNav) return;
  document.documentElement.dataset.learningNav = "1";

  function wrappers() {
    var found = [];
    function walk(node) {
      if (!node || !node.querySelectorAll) return;
      node.querySelectorAll(".has-submenu-wrapper").forEach(function (wrap) { found.push(wrap); });
      node.querySelectorAll("*").forEach(function (el) {
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    }
    walk(document);
    return found;
  }

  function closeMenus(except) {
    wrappers().forEach(function (wrap) {
      if (wrap === except) return;
      var list = wrap.querySelector(".submenu-list");
      var head = wrap.querySelector(".has-submenu");
      if (list) list.classList.remove("submenu-list--open");
      if (head) head.classList.remove("open");
      var buttonHost = wrap.querySelector("ds-navigation-button");
      var button = buttonHost && buttonHost.shadowRoot && buttonHost.shadowRoot.querySelector("button");
      if (button) button.setAttribute("aria-expanded", "false");
    });
  }

  // The captured dropdowns are positioned for wide screens; between 640px and
  // ~1100px they ran past the right edge. Shift (and if needed narrow) the
  // open one so it stays inside the window.
  function fitSubmenu(list) {
    list.style.transform = "";
    list.style.maxWidth = "";
    var room = window.innerWidth - 32;
    var r = list.getBoundingClientRect();
    if (!r.width) return;
    if (r.width > room) {
      list.style.maxWidth = room + "px";
      r = list.getBoundingClientRect();
    }
    var dx = 0;
    if (r.right > window.innerWidth - 16) dx = window.innerWidth - 16 - r.right;
    if (r.left + dx < 16) dx = 16 - r.left;
    if (dx) list.style.transform = "translateX(" + Math.round(dx) + "px)";
  }

  function wrapperFrom(path) {
    for (var i = 0; i < path.length; i++) {
      if (path[i].classList && path[i].classList.contains("has-submenu-wrapper")) return path[i];
    }
    return null;
  }

  function insideMenu(path) {
    for (var i = 0; i < path.length; i++) {
      if (path[i].classList && path[i].classList.contains("submenu-list")) return true;
    }
    return false;
  }

  var LOCAL = {
    "/certifications": "/learning/certifications",
    "/get-certified": "/learning/get-certified",
    "/my-learning": "/learning/my-learning",
    "/my-learning/my-learning-list": "/learning/my-learning/activity",
    "/my-learning/activity": "/learning/my-learning/activity",
    "/my-learning/certifications": "/learning/my-learning/certifications",
    "/my-learning/subscription": "/learning/my-learning/subscription",
    "/my-learning/instructor-led-training": "/learning/my-learning/instructor-led-training",
    "/my-learning/practice-systems": "/learning/my-learning/practice-systems",
    "/my-learning/live-sessions": "/learning/my-learning/live-sessions",
    "/partners": "/learning/partners",
    "/students": "/learning/students",
    "/enterprise-support": "/learning/enterprise-support"
  };

  function localHref(href) {
    var url;
    try { url = new URL(href, location.origin); } catch (err) { return ""; }
    var path = url.pathname.replace(/\/$/, "") || "/";
    if (path.indexOf("/learning/") === 0) path = path.slice("/learning".length);
    return LOCAL[path] || "";
  }

  function retarget(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("a[href]").forEach(function (a) {
      var next = localHref(a.getAttribute("href"));
      if (!next) return;
      a.setAttribute("href", next);
      a.removeAttribute("target");
    });
    root.querySelectorAll("*").forEach(function (el) {
      if (el.shadowRoot) retarget(el.shadowRoot);
    });
  }

  function keepLocal() { retarget(document); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", keepLocal);
  else keepLocal();

  // Captured Learning pages keep the carousel markup but not the React
  // runtime that slides it. Move the track by one card and keep the
  // thumbnails in step.
  function setupCarousels() {
    document.querySelectorAll("section").forEach(function (section) {
      var track = section.querySelector('[class*="Carousel_content__"]');
      if (!track || track.dataset.carouselReady) return;
      var next = section.querySelector('button[aria-label="Next item"]');
      var prev = section.querySelector('button[aria-label="Previous item"]');
      if (!next || !prev) return;
      var items = Array.prototype.filter.call(track.children, function (el) { return el.nodeType === 1; });
      if (items.length < 2) return;
      track.dataset.carouselReady = "1";
      var index = 0;
      var loop = !prev.disabled;
      var origin = 0;
      var matrix = getComputedStyle(track).transform;
      var parts = matrix && matrix !== "none" ? matrix.match(/matrix\(([^)]+)\)/) : null;
      if (parts) origin = parseFloat(parts[1].split(",")[4]) || 0;
      var thumbs = section.querySelectorAll('button[class*="thumbnail"]');

      function stride() {
        var first = items[0].getBoundingClientRect();
        var second = items[1].getBoundingClientRect();
        return Math.round(second.left - first.left) || Math.round(first.width);
      }
      function paint() {
        track.style.transition = "transform 450ms ease";
        track.style.transform = "translate3d(" + (origin - index * stride()) + "px, 0, 0)";
        thumbs.forEach(function (thumb, thumbIndex) {
          var on = thumbIndex === index;
          thumb.classList.toggle("HeroBannerCarousel_active__2MpWi", on);
          if (on) thumb.setAttribute("aria-current", "step");
          else thumb.removeAttribute("aria-current");
        });
        if (!loop) {
          prev.disabled = index === 0;
          next.disabled = index === items.length - 1;
        }
      }
      function go(delta) {
        var count = items.length;
        var nextIndex = index + delta;
        index = loop ? (nextIndex + count) % count : Math.max(0, Math.min(count - 1, nextIndex));
        paint();
      }
      next.addEventListener("click", function (event) {
        event.preventDefault();
        go(1);
      });
      prev.addEventListener("click", function (event) {
        event.preventDefault();
        go(-1);
      });
      thumbs.forEach(function (thumb, thumbIndex) {
        thumb.addEventListener("click", function (event) {
          event.preventDefault();
          index = thumbIndex;
          paint();
        });
      });
      if (section.className.indexOf("HeroBanner") !== -1) {
        var timer = window.setInterval(function () { go(1); }, 7000);
        section.addEventListener("mouseenter", function () { window.clearInterval(timer); });
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupCarousels);
  else setupCarousels();

  // ---- Profile menu --------------------------------------------------------
  // The captured header keeps the avatar icon, but learning.sap.com builds the
  // dropdown with its own script, which is not part of the copy, so clicking
  // the icon did nothing. Build the same menu here, signed in or not, using
  // the site's local session, sign-in pages and API.
  var SESSION_KEY = "sap-clone-session";
  var PROFILE_KEY = "sap-clone-profile";
  var LOCAL_PROFILE_LINKS = {
    "https://notify.sap.com/inbox/training": "/inbox",
    "https://account.sap.com": "/account"
  };
  var profilePanel = null;
  var profileOpener = null;

  function store(name, key, value) {
    try {
      if (value === undefined) return window[name].getItem(key);
      if (value === null) window[name].removeItem(key);
      else window[name].setItem(key, value);
    } catch (err) {}
    return null;
  }
  function readJson(key) {
    try { return JSON.parse(store("localStorage", key) || store("sessionStorage", key) || "null"); } catch (err) { return null; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function localProfileUrl(url) {
    if (!url) return "#";
    return LOCAL_PROFILE_LINKS[url.replace(/\/$/, "")] || LOCAL_PROFILE_LINKS[url] || url;
  }
  var apiBasePromise = null;
  function apiBase() {
    if (!apiBasePromise) {
      apiBasePromise = (async function () {
        var local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
        var list = local ? ["http://127.0.0.1:8001/api/v1", "http://127.0.0.1:8000/api/v1", "/api/v1"] : ["/api/v1"];
        for (var i = 0; i < list.length; i++) {
          try { var r = await fetch(list[i] + "/health"); if (r.ok) return list[i]; } catch (err) {}
        }
        return list[0];
      })();
    }
    return apiBasePromise;
  }
  async function fetchProfile(session) {
    try {
      var r = await fetch((await apiBase()) + "/auth/me", { headers: { Authorization: "Bearer " + session.access_token } });
      if (!r.ok) return null;
      var me = await r.json();
      return me && me.profile ? me.profile : null;
    } catch (err) { return null; }
  }
  function profileConfig() {
    var nav = document.querySelector("ds-contextual-navigation");
    try { return JSON.parse((nav && nav.getAttribute("profile")) || "{}") || {}; } catch (err) { return {}; }
  }
  function here() { return location.pathname + location.search; }

  function injectProfileStyles() {
    if (document.getElementById("learning-profile-style")) return;
    var css =
      ".lp-menu{position:fixed;z-index:2147483000;width:360px;max-width:calc(100vw - 16px);box-sizing:border-box;background:#fff;color:#1d2d3e;" +
      "border-radius:12px;box-shadow:0 0 2px rgba(34,53,72,.2),0 8px 32px rgba(34,53,72,.24);padding:24px;font:400 14px/1.43 \"72 Brand Variable\",\"72\",Arial,Helvetica,sans-serif}" +
      ".lp-menu[hidden]{display:none}" +
      ".lp-head{display:flex;flex-direction:column;align-items:center;text-align:center;margin-bottom:16px}" +
      ".lp-avatar{width:64px;height:64px;border-radius:50%;background:#0070f2;color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;margin-bottom:12px}" +
      ".lp-name{font-size:16px;font-weight:700;margin:0}" +
      ".lp-mail{color:#556b82;margin:2px 0 0;word-break:break-all}" +
      ".lp-title{font-size:16px;font-weight:700;margin:0 0 4px}" +
      ".lp-text{color:#556b82;margin:0 0 16px}" +
      ".lp-links{list-style:none;margin:0;padding:12px 0;border-top:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5}" +
      ".lp-links a{display:block;padding:8px 4px;color:#1d2d3e;text-decoration:none;border-radius:6px}" +
      ".lp-links a:hover,.lp-links a:focus-visible{background:#eaecee;outline:none}" +
      ".lp-actions{display:flex;gap:8px;margin-top:16px}" +
      ".lp-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 16px;border-radius:8px;border:1px solid #0070f2;" +
      "font:700 14px \"72 Brand Variable\",\"72\",Arial,sans-serif;text-decoration:none;cursor:pointer;background:#fff;color:#0070f2}" +
      ".lp-btn--primary{background:#0070f2;color:#fff}" +
      ".lp-btn:hover{filter:brightness(.95)}" +
      ".lp-btn:focus-visible{outline:2px solid #0070f2;outline-offset:2px}";
    var style = document.createElement("style");
    style.id = "learning-profile-style";
    style.textContent = css;
    document.head.appendChild(style);
  }

  function renderProfile(profile) {
    var cfg = profileConfig();
    var next = encodeURIComponent(here());
    if (!profile) {
      return '<div class="lp-head"><p class="lp-title">Welcome to SAP Learning</p>' +
        '<p class="lp-text">Log in or create a free account to track your progress, save content and access your certifications.</p></div>' +
        '<div class="lp-actions"><a class="lp-btn" href="/register?next=' + next + '">Register</a>' +
        '<a class="lp-btn lp-btn--primary" href="/login?next=' + next + '">Log in</a></div>';
    }
    var first = profile.first_name || (profile.email || "").split("@")[0] || "";
    var name = profile.display_name || (first + " " + (profile.last_name || "")).trim();
    var initials = ((first[0] || "") + ((profile.last_name || "")[0] || "")).toUpperCase() || "?";
    var links = (cfg.links || []).map(function (l) {
      return '<li><a href="' + esc(localProfileUrl(l.url)) + '">' + esc(l.title) + "</a></li>";
    }).join("");
    links += '<li><a href="' + esc(localProfileUrl(cfg.accountManagementUrl || "https://account.sap.com")) + '">Manage account</a></li>';
    return '<div class="lp-head"><div class="lp-avatar" aria-hidden="true">' + esc(initials) + "</div>" +
      '<p class="lp-name">' + esc(name) + '</p><p class="lp-mail">' + esc(profile.email || "") + "</p></div>" +
      '<ul class="lp-links">' + links + "</ul>" +
      '<div class="lp-actions"><button type="button" class="lp-btn" data-lp-logout>Log out</button></div>';
  }

  function placeProfile() {
    if (!profilePanel || !profileOpener) return;
    var r = profileOpener.getBoundingClientRect();
    if (!r.width && !r.height) {
      // Opener not laid out (hidden at this width): anchor under the header.
      var nav = document.querySelector("ds-contextual-navigation");
      var hb = nav ? nav.getBoundingClientRect().bottom : 0;
      profilePanel.style.top = Math.round(Math.max(0, hb) + 8) + "px";
      profilePanel.style.right = "8px";
      return;
    }
    profilePanel.style.top = Math.round(r.bottom + 10) + "px";
    var maxRight = window.innerWidth - profilePanel.offsetWidth - 8;
    var right = Math.max(8, Math.min(maxRight, Math.round(window.innerWidth - r.right - 8)));
    profilePanel.style.right = right + "px";
  }

  function closeProfile() {
    if (!profilePanel || profilePanel.hidden) return;
    profilePanel.hidden = true;
    if (profileOpener) profileOpener.setAttribute("aria-expanded", "false");
  }

  async function openProfile(opener) {
    injectProfileStyles();
    closeSearch();
    closeMobile();
    profileOpener = opener;
    if (!profilePanel) {
      profilePanel = document.createElement("div");
      profilePanel.className = "lp-menu";
      profilePanel.setAttribute("role", "dialog");
      profilePanel.setAttribute("aria-label", "Profile");
      profilePanel.hidden = true;
      document.body.appendChild(profilePanel);
      profilePanel.addEventListener("click", function (ev) {
        var target = ev.target.closest && ev.target.closest("[data-lp-logout]");
        if (target) { ev.preventDefault(); logOut(); }
      });
    }
    var session = readJson(SESSION_KEY);
    var profile = session ? readJson(PROFILE_KEY) : null;
    profilePanel.innerHTML = renderProfile(profile);
    profilePanel.hidden = false;
    openedAtScroll = window.scrollY;
    opener.setAttribute("aria-expanded", "true");
    placeProfile();
    var first = profilePanel.querySelector("a,button");
    if (first) first.focus({ preventScroll: true });
    if (session && !profile) {
      var fresh = await fetchProfile(session);
      if (fresh && !profilePanel.hidden) {
        store("localStorage", PROFILE_KEY, JSON.stringify(fresh));
        profilePanel.innerHTML = renderProfile(fresh);
        placeProfile();
      }
    }
  }

  async function logOut() {
    var session = readJson(SESSION_KEY);
    if (session) {
      try {
        await fetch((await apiBase()) + "/auth/signout", { method: "POST", headers: { Authorization: "Bearer " + session.access_token } });
      } catch (err) {}
    }
    ["localStorage", "sessionStorage"].forEach(function (s) {
      store(s, SESSION_KEY, null);
      store(s, PROFILE_KEY, null);
    });
    location.reload();
  }

  function profileHostFrom(path) {
    for (var i = 0; i < path.length; i++) {
      if (path[i].tagName === "DS-CONTEXTUAL-NAVIGATION-PROFILE") return path[i];
    }
    return null;
  }

  window.addEventListener("resize", placeProfile);
  // Close once the page has really scrolled away (not on 1-2px layout nudges
  // from images or carousels loading in).
  var openedAtScroll = 0;
  window.addEventListener("scroll", function () {
    if (profilePanel && !profilePanel.hidden && Math.abs(window.scrollY - openedAtScroll) > 40) closeProfile();
  }, { passive: true });

  document.addEventListener("click", function (e) {
    var path = e.composedPath ? e.composedPath() : [];
    var host = profileHostFrom(path);
    if (host) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeMenus(null);
      if (profilePanel && !profilePanel.hidden) closeProfile();
      else openProfile(host);
      return;
    }
    if (profilePanel && path.indexOf(profilePanel) === -1) closeProfile();
    var link = null;
    for (var i = 0; i < path.length; i++) {
      if (path[i].tagName === "A") { link = path[i]; break; }
    }
    if (link) {
      var next = localHref(link.getAttribute("href") || "");
      if (next) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (location.pathname !== next) location.assign(next);
        return;
      }
    }
    if (link && ((link.getAttribute("aria-label") || "") === "SAP Logo" || (link.getAttribute("title") || "") === "SAP Logo")) {
      if (location.pathname === "/") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      location.assign("/");
      return;
    }
    if (insideMenu(path)) return;
    var wrap = wrapperFrom(path);
    if (!wrap) {
      closeMenus(null);
      return;
    }
    var list = wrap.querySelector(".submenu-list");
    if (!list) return;
    var willOpen = !list.classList.contains("submenu-list--open");
    closeMenus(null);
    if (!willOpen) return;
    list.classList.add("submenu-list--open");
    var head = wrap.querySelector(".has-submenu");
    if (head) head.classList.add("open");
    fitSubmenu(list);
    var buttonHost = wrap.querySelector("ds-navigation-button");
    var button = buttonHost && buttonHost.shadowRoot && buttonHost.shadowRoot.querySelector("button");
    if (button) button.setAttribute("aria-expanded", "true");
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeMenus(null);
      if (profilePanel && !profilePanel.hidden) {
        closeProfile();
        if (profileOpener) profileOpener.focus();
      }
      return;
    }
    // Keyboard users: Enter or Space on the avatar opens the menu too.
    if ((e.key === "Enter" || e.key === " ") && profileHostFrom(e.composedPath ? e.composedPath() : [])) {
      e.preventDefault();
      var host = profileHostFrom(e.composedPath());
      if (profilePanel && !profilePanel.hidden) closeProfile();
      else openProfile(host);
    }
  });

  // Make the avatar reachable and announced as a menu button.
  function prepareProfileOpener() {
    var nav = document.querySelector("ds-contextual-navigation");
    var host = nav && nav.shadowRoot && nav.shadowRoot.querySelector("ds-contextual-navigation-profile");
    if (!host || host.hasAttribute("tabindex")) return;
    host.setAttribute("tabindex", "0");
    host.setAttribute("role", "button");
    host.setAttribute("aria-haspopup", "dialog");
    host.setAttribute("aria-expanded", "false");
    host.setAttribute("aria-label", "Profile");
    host.style.cursor = "pointer";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prepareProfileOpener);
  else prepareProfileOpener();

  // ---- Search and small-screen menu ---------------------------------------
  // The header's search icon and its phone layout (burger menu) are driven by
  // learning.sap.com's own scripts, which are not part of the copy: the search
  // icon did nothing, and below 640px the menu, search and profile were all
  // hidden. Wire the search icon to the site's search page, and on phones show
  // the icons plus a burger that lists the same header links.
  var searchPanel = null;
  var mobilePanel = null;
  var burger = null;

  function navEl() { return document.querySelector("ds-contextual-navigation"); }
  function navJson(name, fallback) {
    var nav = navEl();
    try { return JSON.parse((nav && nav.getAttribute(name)) || "null") || fallback; } catch (err) { return fallback; }
  }
  function headerBottom() {
    var nav = navEl();
    return nav ? Math.max(0, Math.round(nav.getBoundingClientRect().bottom)) : 0;
  }
  // The header JSON still holds the live sap.com URLs; the desktop menu's
  // rendered links were made local when captured. Reuse those (by link text)
  // so the phone menu goes to the same local pages.
  var desktopLinks = null;
  function desktopHref(title) {
    if (!desktopLinks) {
      desktopLinks = {};
      (function walk(root) {
        root.querySelectorAll("a[href]").forEach(function (a) {
          var t = a.textContent.trim();
          var h = a.getAttribute("href");
          if (t && h && h.charAt(0) === "/" && !desktopLinks[t]) desktopLinks[t] = h;
        });
        root.querySelectorAll("*").forEach(function (el) { if (el.shadowRoot) walk(el.shadowRoot); });
      })((navEl() && navEl().shadowRoot) || document);
    }
    return desktopLinks[String(title || "").trim()] || "";
  }
  var HOSTS = {
    "support.sap.com": "/support", "help.sap.com": "/help", "community.sap.com": "/community",
    "jobs.sap.com": "/careers", "news.sap.com": "/news", "learning.sap.com": "/learning"
  };
  function linkHref(url, title) {
    url = url || "";
    if (!/^https?:/i.test(url)) return localHref(url) || url || "#";
    var mapped = desktopHref(title);
    if (mapped) return mapped;
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, "");
      if (host === "sap.com") return (u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/");
      if (HOSTS[host]) return HOSTS[host];
    } catch (err) {}
    return url;
  }

  function injectPanelStyles() {
    if (document.getElementById("learning-panel-style")) return;
    var font = "\"72 Brand Variable\",\"72\",Arial,Helvetica,sans-serif";
    var css =
      ".lp-search,.lp-mnav{position:fixed;left:0;right:0;z-index:2147482990;background:#fff;color:#1d2d3e;box-sizing:border-box;" +
      "box-shadow:0 8px 16px rgba(34,53,72,.16);font:400 14px/1.43 " + font + "}" +
      ".lp-search[hidden],.lp-mnav[hidden]{display:none}" +
      ".lp-search{padding:16px}" +
      ".lp-search form{display:flex;gap:8px;max-width:960px;margin:0 auto}" +
      ".lp-search input{flex:1;min-width:0;height:40px;padding:0 12px;border:1px solid #556b82;border-radius:8px;font:400 16px " + font + ";color:#1d2d3e}" +
      ".lp-search input:focus{outline:2px solid #0070f2;outline-offset:1px}" +
      ".lp-search button{height:40px;padding:0 16px;border:0;border-radius:8px;background:#0070f2;color:#fff;font:700 14px " + font + ";cursor:pointer}" +
      ".lp-mnav{bottom:0;overflow-y:auto;padding:8px 16px 32px;overscroll-behavior:contain}" +
      ".lp-mnav details{border-bottom:1px solid #e5e5e5}" +
      ".lp-mnav summary{list-style:none;display:flex;justify-content:space-between;align-items:center;padding:14px 4px;font-weight:700;font-size:16px;cursor:pointer}" +
      ".lp-mnav summary::-webkit-details-marker{display:none}" +
      ".lp-mnav summary::after{content:\"\";width:8px;height:8px;border:solid #1d2d3e;border-width:0 2px 2px 0;transform:rotate(45deg);margin:0 6px 4px 0;transition:transform .15s}" +
      ".lp-mnav details[open]>summary::after{transform:rotate(-135deg);margin-bottom:-4px}" +
      ".lp-mnav .lp-cat{margin:8px 4px 4px;font-weight:700;color:#556b82;font-size:12px;text-transform:uppercase;letter-spacing:.02em}" +
      ".lp-mnav ul{list-style:none;margin:0 0 8px;padding:0}" +
      ".lp-mnav a{display:block;padding:8px 4px;color:#1d2d3e;text-decoration:none;border-radius:6px}" +
      ".lp-mnav a:hover,.lp-mnav a:focus-visible{background:#eaecee;outline:none}" +
      ".lp-mnav .lp-top{display:block;padding:14px 4px;font-weight:700;font-size:16px;border-bottom:1px solid #e5e5e5;border-radius:0}";
    var style = document.createElement("style");
    style.id = "learning-panel-style";
    style.textContent = css;
    document.head.appendChild(style);
  }

  function closeSearch() {
    if (searchPanel) searchPanel.hidden = true;
  }
  function closeMobile() {
    if (!mobilePanel || mobilePanel.hidden) return;
    mobilePanel.hidden = true;
    document.documentElement.style.overflow = "";
    if (burger) burger.setAttribute("aria-expanded", "false");
  }
  function placePanels() {
    var top = headerBottom() + "px";
    if (searchPanel) searchPanel.style.top = top;
    if (mobilePanel) mobilePanel.style.top = top;
  }

  function toggleSearch() {
    injectPanelStyles();
    if (!searchPanel) {
      var cfg = navJson("search-config", {});
      searchPanel = document.createElement("div");
      searchPanel.className = "lp-search";
      searchPanel.setAttribute("role", "search");
      searchPanel.hidden = true;
      searchPanel.innerHTML = '<form method="get" action="' + esc(cfg.url || "/learning/search") + '">' +
        '<input type="search" name="' + esc(cfg.inputName || "query") + '" placeholder="' + esc(cfg.placeholder || "Search") + '" aria-label="Search" autocomplete="off">' +
        '<button type="submit">Search</button></form>';
      document.body.appendChild(searchPanel);
    }
    if (!searchPanel.hidden) { closeSearch(); return; }
    closeMobile();
    closeProfile();
    placePanels();
    searchPanel.hidden = false;
    var input = searchPanel.querySelector("input");
    var q = new URLSearchParams(location.search).get(input.name);
    if (q && !input.value) input.value = q;
    input.focus({ preventScroll: true });
  }

  // Skip separators ("-" with no URL) and links with no local copy, as the
  // desktop menu does.
  function itemLinks(items) {
    return (items || []).map(function (l) {
      if (!l.url || l.title === "-") return "";
      var href = linkHref(l.url, l.title);
      if (/^https?:/i.test(href)) return "";
      return '<li><a href="' + esc(href) + '">' + esc(l.title) + "</a></li>";
    }).join("");
  }

  function renderMobile() {
    var html = "";
    navJson("main-links", []).forEach(function (m) {
      var rows = m.subMenuRows || [];
      if (!rows.length) {
        html += '<a class="lp-top" href="' + esc(linkHref(m.url, m.title)) + '">' + esc(m.title) + "</a>";
        return;
      }
      html += "<details><summary>" + esc(m.title) + "</summary>";
      rows.forEach(function (row) {
        (row.subMenuLinkItems || []).forEach(function (c) {
          if (c.category) html += '<p class="lp-cat">' + esc(c.category) + "</p>";
          html += "<ul>" + itemLinks(c.items) + "</ul>";
        });
      });
      html += "</details>";
    });
    var nav = navEl();
    var explore = navJson("explore-sap-link", null);
    if (explore && !(nav && nav.getAttribute("hide-explore-sap-link") === "true")) {
      html += "<details><summary>" + esc(explore.title || "Explore SAP") + "</summary>";
      (explore.subMenuRows || []).forEach(function (row) {
        (row.subMenuLinkItems || []).forEach(function (c) {
          if (c.url) html += '<a class="lp-cat" href="' + esc(linkHref(c.url, c.category)) + '">' + esc(c.category) + "</a>";
          else if (c.category) html += '<p class="lp-cat">' + esc(c.category) + "</p>";
          html += "<ul>" + itemLinks(c.items) + "</ul>";
        });
      });
      html += "</details>";
    }
    return html;
  }

  function toggleMobile() {
    injectPanelStyles();
    if (!mobilePanel) {
      mobilePanel = document.createElement("nav");
      mobilePanel.className = "lp-mnav";
      mobilePanel.setAttribute("aria-label", "Learning menu");
      mobilePanel.hidden = true;
      mobilePanel.innerHTML = renderMobile();
      document.body.appendChild(mobilePanel);
    }
    if (!mobilePanel.hidden) { closeMobile(); return; }
    closeSearch();
    closeProfile();
    placePanels();
    mobilePanel.hidden = false;
    document.documentElement.style.overflow = "hidden";
    if (burger) burger.setAttribute("aria-expanded", "true");
  }

  function prepareHeader() {
    var nav = navEl();
    var sr = nav && nav.shadowRoot;
    if (!sr || sr.getElementById("lp-mobile-style")) return;
    var style = document.createElement("style");
    style.id = "lp-mobile-style";
    style.textContent =
      ".lp-burger{display:none;align-items:center;justify-content:center;inline-size:40px;block-size:40px;padding:0;border:0;border-radius:8px;background:none;color:inherit;cursor:pointer}" +
      ".lp-burger:focus-visible{outline:2px solid #0070f2}" +
      "@media (max-width:639.98px){" +
      ".actions .search-button,.actions ds-contextual-navigation-profile{display:flex!important}" +
      ".lp-burger{display:flex}}";
    sr.appendChild(style);
    var actions = sr.querySelector(".actions");
    if (!actions) return;
    burger = document.createElement("button");
    burger.type = "button";
    burger.className = "lp-burger";
    burger.setAttribute("aria-label", "Menu");
    burger.setAttribute("aria-expanded", "false");
    burger.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4.5h16M2 10h16M2 15.5h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    actions.appendChild(burger);
    var searchHost = actions.querySelector(".search-button");
    if (searchHost) searchHost.style.cursor = "pointer";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prepareHeader);
  else prepareHeader();

  function hasClass(path, cls) {
    for (var i = 0; i < path.length; i++) {
      if (path[i].classList && path[i].classList.contains(cls)) return path[i];
    }
    return null;
  }

  document.addEventListener("click", function (e) {
    var path = e.composedPath ? e.composedPath() : [];
    if (hasClass(path, "lp-burger")) { e.preventDefault(); toggleMobile(); return; }
    if (hasClass(path, "search-button") && path.indexOf(navEl()) !== -1) { e.preventDefault(); toggleSearch(); return; }
    if (searchPanel && !searchPanel.hidden && path.indexOf(searchPanel) === -1) closeSearch();
    if (mobilePanel && !mobilePanel.hidden && path.indexOf(mobilePanel) === -1 && !profileHostFrom(path)) closeMobile();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (searchPanel && !searchPanel.hidden) closeSearch();
    if (mobilePanel && !mobilePanel.hidden) { closeMobile(); if (burger) burger.focus(); }
  });
  window.addEventListener("resize", function () {
    placePanels();
    wrappers().forEach(function (wrap) {
      var list = wrap.querySelector(".submenu-list--open");
      if (list) fitSubmenu(list);
    });
    if (window.innerWidth >= 640) closeMobile();
  });
})();
