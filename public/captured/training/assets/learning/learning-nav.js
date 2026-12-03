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

  document.addEventListener("click", function (e) {
    var path = e.composedPath ? e.composedPath() : [];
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
    var buttonHost = wrap.querySelector("ds-navigation-button");
    var button = buttonHost && buttonHost.shadowRoot && buttonHost.shadowRoot.querySelector("button");
    if (button) button.setAttribute("aria-expanded", "true");
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeMenus(null);
  });
})();
