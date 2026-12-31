/* LaunchDossier — static MVP app (vanilla JS, no dependencies) */
(function () {
  "use strict";

  var STORAGE_KEY = "launchdossier.v1";
  var THEME_KEY = "launchdossier.theme";

  var CATEGORY_META = [
    { id: "all", label: "All channels" },
    { id: "launchpad", label: "Launchpads" },
    { id: "directory", label: "Directories" },
    { id: "ai_directory", label: "AI directories" },
    { id: "subreddit", label: "Subreddits" },
    { id: "community", label: "Communities" },
    { id: "newsletter", label: "Newsletters" }
  ];
  var CATEGORY_LABEL = {
    launchpad: "Launchpad",
    directory: "Directory",
    ai_directory: "AI directory",
    subreddit: "Subreddit",
    community: "Community",
    newsletter: "Newsletter"
  };
  var PRICE_ORDER = { free: 0, freemium: 1, paid: 2 };

  var channels = [];
  var state = { submitted: {}, saved: {} };
  var filters = {
    q: "",
    category: "all",
    pricing: "all",
    tag: "all",
    quickWins: false,
    verifiedOnly: false,
    sort: "recommended"
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function escapeAttr(str) { return escapeHtml(str); }

  function domainOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; }
  }

  /* ---------- persistence ---------- */
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          state.submitted = parsed.submitted && typeof parsed.submitted === "object" ? parsed.submitted : {};
          state.saved = parsed.saved && typeof parsed.saved === "object" ? parsed.saved : {};
        }
      }
    } catch (e) { /* localStorage unavailable: run in-memory */ }
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
  }
  function loadTheme() {
    var t = "light";
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") t = saved;
      else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) t = "dark";
    } catch (e) { /* ignore */ }
    applyTheme(t);
  }

  /* ---------- derived stats ---------- */
  function countBy(arr, fn) {
    return arr.reduce(function (acc, item) { var k = fn(item); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  }
  function submittedCount() { return channels.filter(function (c) { return !!state.submitted[c.id]; }).length; }
  function savedCount() { return channels.filter(function (c) { return !!state.saved[c.id]; }).length; }

  function renderStats() {
    var byPrice = countBy(channels, function (c) { return c.pricing; });
    var byCat = countBy(channels, function (c) { return c.category; });
    var verified = channels.filter(function (c) { return c.verified; }).length;
    var withSubmit = channels.filter(function (c) { return !!c.submit_url; }).length;
    var freeDirect = channels.filter(function (c) { return c.pricing === "free" && !!c.submit_url; }).length;
    var items = [
      { label: "Channels", value: channels.length, sub: "checked 2026-12-31" },
      { label: "Free", value: byPrice.free || 0, sub: "no fee to list" },
      { label: "Direct submit link", value: withSubmit, sub: "goes straight to the form" },
      { label: "Opened directly", value: verified, sub: "of " + channels.length + " pages" }
    ];
    $("#stats").innerHTML = items.map(function (it) {
      return '<div class="stat"><dt>' + escapeHtml(it.label) + '</dt><dd>' + it.value + ' <small>' + escapeHtml(it.sub) + '</small></dd></div>';
    }).join("") + '<div class="stat"><dt>Free + direct link</dt><dd>' + freeDirect + ' <small>quick wins</small></dd></div>';
    // subtle: keep cat counts referenced for future use without lint noise
    return { byCat: byCat };
  }

  /* ---------- filter option builders ---------- */
  function buildCategoryTabs() {
    var byCat = countBy(channels, function (c) { return c.category; });
    var html = CATEGORY_META.map(function (m) {
      var n = m.id === "all" ? channels.length : (byCat[m.id] || 0);
      return '<button type="button" class="tab" role="tab" data-category="' + m.id + '" aria-selected="' + (filters.category === m.id ? "true" : "false") + '">' +
        escapeHtml(m.label) + ' <span class="n">' + n + '</span></button>';
    }).join("");
    $("#categoryTabs").innerHTML = html;
  }

  function buildPriceChips() {
    var opts = [
      { id: "all", label: "Any" },
      { id: "free", label: "Free" },
      { id: "freemium", label: "Freemium" },
      { id: "paid", label: "Paid" }
    ];
    var byPrice = countBy(channels, function (c) { return c.pricing; });
    $("#priceChips").innerHTML = opts.map(function (o) {
      var n = o.id === "all" ? channels.length : (byPrice[o.id] || 0);
      return '<button type="button" class="chip" data-pricing="' + o.id + '" aria-pressed="' + (filters.pricing === o.id ? "true" : "false") + '">' +
        escapeHtml(o.label) + ' · ' + n + '</button>';
    }).join("");
  }

  function allTags() {
    var counts = {};
    channels.forEach(function (c) {
      (c.best_for || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); })
      .map(function (t) { return { tag: t, n: counts[t] }; });
  }

  function buildTagChips() {
    var tags = allTags();
    var html = '<button type="button" class="chip" data-tag="all" aria-pressed="' + (filters.tag === "all" ? "true" : "false") + '">Any</button>';
    html += tags.map(function (t) {
      return '<button type="button" class="chip" data-tag="' + escapeAttr(t.tag) + '" aria-pressed="' + (filters.tag === t.tag ? "true" : "false") + '">' +
        escapeHtml(t.tag) + ' · ' + t.n + '</button>';
    }).join("");
    $("#tagChips").innerHTML = html;
  }

  /* ---------- filtering ---------- */
  function matches(c) {
    if (filters.category !== "all" && c.category !== filters.category) return false;
    if (filters.pricing !== "all" && c.pricing !== filters.pricing) return false;
    if (filters.tag !== "all" && (c.best_for || []).indexOf(filters.tag) === -1) return false;
    if (filters.quickWins && !(c.pricing === "free" && c.submit_url)) return false;
    if (filters.verifiedOnly && !c.verified) return false;
    if (filters.q) {
      var q = filters.q.toLowerCase();
      var hay = [c.name, c.url, c.submit_url || "", c.category, c.pricing, c.price_note, c.approval_time, c.tip, (c.best_for || []).join(" "), c.name.replace(/^r\//, "")].join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }

  function sortList(list) {
    var arr = list.slice();
    if (filters.sort === "dr") {
      arr.sort(function (a, b) { return (b.dr || -1) - (a.dr || -1) || a.name.localeCompare(b.name); });
    } else if (filters.sort === "price") {
      arr.sort(function (a, b) { return (PRICE_ORDER[a.pricing] - PRICE_ORDER[b.pricing]) || (b.dr || 0) - (a.dr || 0); });
    } else if (filters.sort === "az") {
      arr.sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    // "recommended" keeps the curated dataset order (launchpads -> directories -> AI -> communities -> newsletters -> subreddits)
    return arr;
  }

  function hasActiveFilters() {
    return filters.q !== "" || filters.category !== "all" || filters.pricing !== "all" || filters.tag !== "all" || filters.quickWins || filters.verifiedOnly;
  }

  /* ---------- rendering ---------- */
  function cardHtml(c, index) {
    var submitted = !!state.submitted[c.id];
    var saved = !!state.saved[c.id];
    var cls = "card" + (submitted ? " is-submitted" : "") + (saved ? " is-saved" : "");
    var tags = (c.best_for || []).map(function (t) { return '<span class="tag">' + escapeHtml(t) + '</span>'; }).join("");
    var drBadge = c.dr ? '<span class="badge b-dr" title="' + escapeAttr(c.dr_source || "") + '">DR ' + c.dr + '</span>' : '';
    var verBadge = c.verified
      ? '<span class="badge b-verified" title="' + escapeAttr(c.verification_note || "Page opened directly") + '">verified</span>'
      : '<span class="badge b-unverified" title="' + escapeAttr(c.verification_note || "") + '">unverified · search-checked</span>';
    var submitBtn = c.submit_url
      ? '<a class="mini mini-primary" href="' + escapeAttr(c.submit_url) + '" target="_blank" rel="noopener noreferrer">Submit here ↗</a>'
      : '<span class="mini" title="' + escapeAttr(c.verification_note || "No public submit form — see the tip") + '">No direct form</span>';
    var idAttr = escapeAttr(c.id);
    return '' +
      '<article class="' + cls + '" data-id="' + idAttr + '" data-index="' + index + '" aria-label="' + escapeAttr(c.name) + '">' +
        '<div class="card-head">' +
          '<span class="rank" aria-hidden="true">' + (index + 1) + '</span>' +
          '<div class="card-titles">' +
            '<h3 class="card-title">' + escapeHtml(c.name) + '</h3>' +
            '<p class="card-domain">' + escapeHtml(domainOf(c.url)) + '</p>' +
            '<div class="card-flags">' +
              '<span class="badge b-cat-' + escapeAttr(c.category) + '">' + escapeHtml(CATEGORY_LABEL[c.category] || c.category) + '</span>' +
              '<span class="badge b-' + escapeAttr(c.pricing) + '">' + escapeHtml(c.pricing) + '</span>' +
              drBadge + verBadge +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="card-price">' + escapeHtml(c.price_note) + '</p>' +
        '<div class="card-meta">' +
          '<span><b>Approval:</b> ' + escapeHtml(c.approval_time) + '</span>' +
          '<span><b>Checked:</b> ' + escapeHtml(c.source_checked_at) + '</span>' +
        '</div>' +
        '<p class="card-tip"><b>Tip:</b> ' + escapeHtml(c.tip) + '</p>' +
        '<div class="card-tags">' + tags + '</div>' +
        '<div class="card-foot">' +
          '<div class="card-links">' +
            '<a class="mini" href="' + escapeAttr(c.url) + '" target="_blank" rel="noopener noreferrer">Visit ↗</a>' +
            submitBtn +
          '</div>' +
          '<div class="card-checks">' +
          '<button type="button" class="check check-save" data-action="save" data-id="' + idAttr + '" data-on="' + saved + '" aria-pressed="' + saved + '">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1z" fill="' + (saved ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>' +
            '<span>' + (saved ? "Saved" : "Save") + '</span></button>' +
          '<button type="button" class="check check-submit" data-action="submit" data-id="' + idAttr + '" data-on="' + submitted + '" aria-pressed="' + submitted + '">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<span>' + (submitted ? "Submitted" : "Mark submitted") + '</span></button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function render() {
    var list = sortList(channels.filter(matches));
    var grid = $("#grid");
    if (!list.length) {
      grid.innerHTML = "";
      $("#emptyState").hidden = false;
    } else {
      $("#emptyState").hidden = true;
      grid.innerHTML = list.map(cardHtml).join("");
    }
    var total = channels.length;
    $("#resultCount").innerHTML = "Showing <strong>" + list.length + "</strong> of " + total + " channels" +
      (hasActiveFilters() ? " — filtered" : "");
    $("#clearFilters").hidden = !hasActiveFilters();
    updateProgress();
  }

  function updateProgress() {
    var s = submittedCount();
    var total = channels.length;
    var pct = total ? Math.round((s / total) * 100) : 0;
    $("#submittedCount").textContent = s;
    $("#savedCount").textContent = savedCount();
    $("#remainingCount").textContent = total - s;
    $("#progressFill").style.width = pct + "%";
    var bar = $("#progressBar");
    bar.setAttribute("aria-valuenow", String(s));
    bar.setAttribute("aria-valuemax", String(total));
  }

  function refreshChipsAndTabs() {
    $$("#categoryTabs .tab").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-category") === filters.category ? "true" : "false"); });
    $$("#priceChips .chip").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-pricing") === filters.pricing ? "true" : "false"); });
    $$("#tagChips .chip").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tag") === filters.tag ? "true" : "false"); });
    $("#quickWins").setAttribute("aria-pressed", filters.quickWins ? "true" : "false");
    $("#verifiedOnly").setAttribute("aria-pressed", filters.verifiedOnly ? "true" : "false");
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------- export ---------- */
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
  }
  function stamp() { return "2026-12-31"; }

  function exportMarkdown() {
    var sub = channels.filter(function (c) { return state.submitted[c.id]; });
    var saved = channels.filter(function (c) { return state.saved[c.id] && !state.submitted[c.id]; });
    var remaining = channels.filter(function (c) { return !state.submitted[c.id] && !state.saved[c.id]; });
    function line(c, box) {
      var link = c.submit_url ? " — [submit](" + c.submit_url + ")" : "";
      return "- [" + box + "] **" + c.name + "** (" + CATEGORY_LABEL[c.category] + ", " + c.pricing + ") — <" + c.url + ">" + link + "\n  - " + c.tip;
    }
    var md = "# LaunchDossier — My Launch Checklist\n\n";
    md += "_Exported " + stamp() + " · " + sub.length + " / " + channels.length + " launched_\n\n";
    md += "## ✅ Submitted (" + sub.length + ")\n\n" + (sub.length ? sub.map(function (c) { return line(c, "x"); }).join("\n") : "_None yet._") + "\n\n";
    md += "## ⭐ Saved (" + saved.length + ")\n\n" + (saved.length ? saved.map(function (c) { return line(c, " "); }).join("\n") : "_None yet._") + "\n\n";
    md += "## ⬜ Not started (" + remaining.length + ")\n\n" + (remaining.length ? remaining.map(function (c) { return line(c, " "); }).join("\n") : "_None left._") + "\n";
    download("launchdossier-checklist.md", md, "text/markdown;charset=utf-8");
    toast("Checklist exported as Markdown");
  }

  function csvCell(v) {
    var s = String(v == null ? "" : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var header = ["id", "name", "category", "pricing", "url", "submit_url", "dr", "approval_time", "best_for", "status", "source_checked_at"];
    var rows = [header.join(",")];
    channels.forEach(function (c) {
      var status = state.submitted[c.id] ? "submitted" : (state.saved[c.id] ? "saved" : "not_started");
      rows.push([c.id, c.name, c.category, c.pricing, c.url, c.submit_url || "", c.dr == null ? "" : c.dr, c.approval_time, (c.best_for || []).join("; "), status, c.source_checked_at].map(csvCell).join(","));
    });
    download("launchdossier-channels.csv", "\ufeff" + rows.join("\n") + "\n", "text/csv;charset=utf-8");
    toast("CSV exported");
  }

  /* ---------- modals ---------- */
  var lastFocus = null;
  function openModal(name) {
    var el = document.getElementById("modal-" + name);
    if (!el) return;
    lastFocus = document.activeElement;
    el.hidden = false;
    document.body.style.overflow = "hidden";
    var focusable = el.querySelector("input, select, button:not(.modal-close), a[href]");
    if (focusable) focusable.focus();
  }
  function closeModals() {
    $$(".modal-backdrop").forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- events ---------- */
  function bindEvents() {
    $("#themeToggle").addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    var search = $("#searchInput");
    var debounce = null;
    search.addEventListener("input", function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () { filters.q = search.value.trim(); render(); }, 90);
    });

    $("#sortSelect").addEventListener("change", function (e) { filters.sort = e.target.value; render(); });

    $("#categoryTabs").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-category]");
      if (!btn) return;
      filters.category = btn.getAttribute("data-category");
      refreshChipsAndTabs(); render();
    });
    $("#priceChips").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-pricing]");
      if (!btn) return;
      filters.pricing = btn.getAttribute("data-pricing");
      refreshChipsAndTabs(); render();
    });
    $("#tagChips").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-tag]");
      if (!btn) return;
      filters.tag = btn.getAttribute("data-tag");
      refreshChipsAndTabs(); render();
    });
    $("#quickWins").addEventListener("click", function () {
      filters.quickWins = !filters.quickWins;
      refreshChipsAndTabs(); render();
      if (filters.quickWins) {
        var g = $("#channels");
        if (g && g.scrollIntoView) g.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    $("#verifiedOnly").addEventListener("click", function () {
      filters.verifiedOnly = !filters.verifiedOnly;
      refreshChipsAndTabs(); render();
    });
    $("#heroQuickWin").addEventListener("click", function () {
      filters.quickWins = true; filters.category = "all"; filters.pricing = "all"; filters.tag = "all"; filters.verifiedOnly = false; filters.q = ""; search.value = "";
      refreshChipsAndTabs(); render();
      $("#channels").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    function clearAll() {
      filters = { q: "", category: "all", pricing: "all", tag: "all", quickWins: false, verifiedOnly: false, sort: filters.sort };
      search.value = "";
      refreshChipsAndTabs(); render();
    }
    $("#clearFilters").addEventListener("click", clearAll);
    $("#emptyClear").addEventListener("click", clearAll);

    $("#grid").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-action]");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      var action = btn.getAttribute("data-action");
      var card = btn.closest(".card");
      if (action === "submit") {
        if (state.submitted[id]) delete state.submitted[id]; else state.submitted[id] = true;
        saveState();
        var nowOn = !!state.submitted[id];
        btn.setAttribute("data-on", String(nowOn));
        btn.setAttribute("aria-pressed", String(nowOn));
        btn.querySelector("span").textContent = nowOn ? "Submitted" : "Mark submitted";
        if (card) card.classList.toggle("is-submitted", nowOn);
        updateProgress();
        if (nowOn) toast("Marked as submitted — " + submittedCount() + " / " + channels.length + " launched");
      } else if (action === "save") {
        if (state.saved[id]) delete state.saved[id]; else state.saved[id] = true;
        saveState();
        var on = !!state.saved[id];
        btn.setAttribute("data-on", String(on));
        btn.setAttribute("aria-pressed", String(on));
        btn.querySelector("span").textContent = on ? "Saved" : "Save";
        btn.querySelector("path").setAttribute("fill", on ? "currentColor" : "none");
        if (card) card.classList.toggle("is-saved", on);
        updateProgress();
      }
    });

    $("#exportMd").addEventListener("click", exportMarkdown);
    $("#exportCsv").addEventListener("click", exportCsv);
    $("#resetProgress").addEventListener("click", function () {
      if (!submittedCount() && !savedCount()) { toast("Nothing to reset yet"); return; }
      state = { submitted: {}, saved: {} };
      saveState();
      render();
      toast("Checklist cleared");
    });

    document.addEventListener("click", function (e) {
      var opener = e.target.closest("[data-modal-open]");
      if (opener) {
        var name = opener.getAttribute("data-modal-open");
        closeModals();
        openModal(name);
        return;
      }
      if (e.target.closest("[data-modal-close]")) { closeModals(); return; }
      if (e.target.classList && e.target.classList.contains("modal-backdrop")) closeModals();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModals();
      if (e.key === "/" && document.activeElement !== search && !document.querySelector(".modal-backdrop:not([hidden])")) {
        var tag = (document.activeElement && document.activeElement.tagName) || "";
        if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") { e.preventDefault(); search.focus(); }
      }
    });

    $("#submitForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      var note = $("#submitNote");
      var name = form.elements.name.value.trim();
      var url = form.elements.url.value.trim();
      if (!name || !url) {
        note.className = "form-note error";
        note.textContent = "Please add at least a channel name and URL.";
        return;
      }
      note.className = "form-note";
      note.textContent = "Thanks! '" + name + "' queued for review in this preview (nothing was sent — checkout and the review inbox are not connected yet).";
      form.reset();
    });
  }

  /* ---------- boot ---------- */
  function init(data) {
    channels = (data || []).slice();
    if (!channels.length) {
      $("#grid").innerHTML = '<p class="empty">Channel data could not be loaded.</p>';
      return;
    }
    loadState();
    loadTheme();
    renderStats();
    buildCategoryTabs();
    buildPriceChips();
    buildTagChips();
    refreshChipsAndTabs();
    bindEvents();
    render();
    document.documentElement.setAttribute("data-ready", "true");
  }

  if (window.LAUNCH_CHANNELS && window.LAUNCH_CHANNELS.length) {
    init(window.LAUNCH_CHANNELS);
  } else {
    // Fallback when the tiny inline data file is stripped: try fetching the JSON (needs http://)
    fetch("data/channels.json").then(function (r) { return r.json(); }).then(init).catch(function () {
      $("#grid").innerHTML = '<p class="empty">Channel data could not be loaded.</p>';
    });
  }
})();
