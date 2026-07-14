(function () {
  "use strict";

  const OVERLAY_ID = "pageLoadingOverlay";
  const BODY_LOCK_CLASS = "page-loading-overlay-open";
  const MIN_VISIBLE_MS = 250;
  const MAX_INITIAL_WAIT_MS = 30000;
  const COUNT_STEP_DELAY_MS = 1;
  const MIN_PROGRESS_VISIBLE_MS = 1200;

  const state = {
    active: false,
    ready: false,
    disabled: window.location.pathname === "/",
    visibleFrom: 0,
    pendingTables: 0,
    pendingRequests: 0,
    initialTracking: true,
    windowLoaded: false,
    domReady: false,
    current: 0,
    total: 0,
    totalSeenAt: 0,
    message: "페이지 로딩 중 입니다.",
    countAnimationFrame: null,
    countStepTimer: null,
    progressWaitTimer: null,
    observer: null,
  };

  const formatNumber = (value) => Number(value || 0).toLocaleString("ko-KR");

  const countRenderableRows = ($table) => {
    return $table.find("tbody tr").filter(function () {
      const $row = window.jQuery(this);
      const text = $row.text().trim();

      if ($row.hasClass("empty-row")) return false;
      if ($row.find("td.dataTables_empty").length) return false;
      if (!text) return false;
      if (text.indexOf("데이터가 없습니다") !== -1) return false;
      if (text.indexOf("조회된 데이터가 없습니다") !== -1) return false;

      return true;
    }).length;
  };

  if (state.disabled) {
    const initialOverlay = document.getElementById(OVERLAY_ID);
    const initialStyle = document.getElementById("pageLoadingOverlayInitialStyle");

    if (initialOverlay) {
      initialOverlay.remove();
    }
    if (initialStyle) {
      initialStyle.remove();
    }
    if (document.body) {
      document.body.classList.remove(BODY_LOCK_CLASS);
    }

    window.PageLoadingOverlay = {
      show: () => {},
      update: () => {},
      hide: () => {},
      track: (promise) => Promise.resolve(promise),
    };
    return;
  }

  const injectStyle = () => {
    if (document.getElementById("pageLoadingOverlayStyle")) return;

    const style = document.createElement("style");
    style.id = "pageLoadingOverlayStyle";
    style.textContent = `
      body.${BODY_LOCK_CLASS} {
        overflow: hidden !important;
      }

      #${OVERLAY_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        display: none;
        align-items: center;
        justify-content: center;
        background: rgba(255, 255, 255, 0.96);
        cursor: wait;
        user-select: none;
        -webkit-user-select: none;
        -ms-user-select: none;
        -webkit-user-drag: none;
      }

      #${OVERLAY_ID}.is-visible {
        display: flex;
      }

      #${OVERLAY_ID} .page-loading-panel {
        min-width: 320px;
        max-width: min(420px, calc(100vw - 32px));
        padding: 24px 28px;
        border-radius: 8px;
        background: #fff;
        box-shadow: 0 18px 45px rgba(15, 23, 42, 0.22);
        text-align: center;
        color: #111827;
      }

      #${OVERLAY_ID} .page-loading-spinner {
        width: 38px;
        height: 38px;
        margin: 0 auto 16px;
        border: 4px solid #e5e7eb;
        border-top-color: #2563eb;
        border-radius: 50%;
        animation: pageLoadingOverlaySpin 0.8s linear infinite;
      }

      #${OVERLAY_ID} .page-loading-message {
        margin-bottom: 10px;
        font-size: 18px;
        font-weight: 700;
      }

      #${OVERLAY_ID} .page-loading-count {
        display: inline-flex;
        align-items: baseline;
        justify-content: center;
        min-width: 170px;
        padding: 2px 0 0;
        color: #1d4ed8;
        font-size: 16px;
        font-weight: 700;
        letter-spacing: 0;
      }

      #${OVERLAY_ID} .page-loading-count.is-hidden {
        display: none;
      }

      @keyframes pageLoadingOverlaySpin {
        to {
          transform: rotate(360deg);
        }
      }
    `;

    document.head.appendChild(style);
  };

  const getOverlay = () => document.getElementById(OVERLAY_ID);

  const createOverlay = () => {
    if (getOverlay()) {
      state.ready = true;
      return;
    }

    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute("role", "alert");
    overlay.setAttribute("aria-live", "assertive");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = `
      <div class="page-loading-panel">
        <div class="page-loading-spinner" aria-hidden="true"></div>
        <div class="page-loading-message">페이지 로딩 중 입니다.</div>
        <div class="page-loading-count">0건 / 0건</div>
      </div>
    `;

    overlay.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    }, true);

    document.body.appendChild(overlay);
    state.ready = true;
  };

  const estimateTableCounts = () => {
    if (!window.jQuery) return 0;

    let total = 0;

    window.jQuery(".datatable").each(function () {
      const $table = window.jQuery(this);

      if (window.jQuery.fn.DataTable && window.jQuery.fn.DataTable.isDataTable($table)) {
        const api = $table.DataTable();
        const info = api.page.info();
        total += info.recordsTotal || info.recordsDisplay || 0;
        return;
      }

      total += countRenderableRows($table);
    });

    return total;
  };

  const render = () => {
    const overlay = getOverlay();
    if (!overlay) return;

    overlay.querySelector(".page-loading-message").textContent = state.message;
    const countElement = overlay.querySelector(".page-loading-count");
    countElement.textContent =
      `${formatNumber(state.current)}건 / ${formatNumber(state.total)}건`;
    countElement.classList.toggle("is-hidden", state.total <= 0);
  };

  const setTotal = (total) => {
    const nextTotal = Math.max(0, Number(total) || 0);
    if (nextTotal === state.total) return;

    const previousTotal = state.total;
    state.total = nextTotal;
    if (previousTotal <= 0 && nextTotal > 0) {
      state.current = 0;
      state.totalSeenAt = Date.now();
    }
    if (state.current > state.total) {
      state.current = state.total;
    }
    render();
  };

  const isReadyToClose = () => {
    const progressShownEnough =
      state.total <= 0 ||
      (state.totalSeenAt > 0 && Date.now() - state.totalSeenAt >= MIN_PROGRESS_VISIBLE_MS);

    return state.windowLoaded && state.pendingTables <= 0 && state.pendingRequests <= 0 && progressShownEnough;
  };

  const animateCountToTarget = (target, onComplete) => {
    if (state.total <= 0) {
      state.current = 0;
      render();
      return;
    }

    if (state.countAnimationFrame) {
      window.cancelAnimationFrame(state.countAnimationFrame);
      state.countAnimationFrame = null;
    }
    if (state.countStepTimer) {
      window.clearTimeout(state.countStepTimer);
      state.countStepTimer = null;
    }

    const end = Math.max(0, Math.min(Number(target) || 0, state.total));

    const step = () => {
      if (state.current === end) {
        state.countStepTimer = null;
        render();

        if (typeof onComplete === "function") {
          onComplete();
        }
        return;
      }

      state.current += state.current < end ? 1 : -1;
      render();

      state.countStepTimer = window.setTimeout(step, COUNT_STEP_DELAY_MS);
    };

    step();
  };

  const animateLoadingCount = () => {
    if (state.total <= 0) {
      state.current = 0;
      render();
      return;
    }

    if (isReadyToClose()) {
      animateCountToTarget(state.total, () => hide(false));
      return;
    }

    const loadingTarget = state.total > 1 ? state.total - 1 : 0;
    if (state.current < loadingTarget) {
      animateCountToTarget(loadingTarget, () => {
        if (state.progressWaitTimer) {
          window.clearTimeout(state.progressWaitTimer);
        }

        const elapsed = state.totalSeenAt > 0 ? Date.now() - state.totalSeenAt : 0;
        const remaining = Math.max(0, MIN_PROGRESS_VISIBLE_MS - elapsed);
        state.progressWaitTimer = window.setTimeout(() => {
          state.progressWaitTimer = null;
          tryInitialHide();
        }, remaining);
      });
    }
  };

  const refreshTotalFromTables = () => {
    const total = estimateTableCounts();
    setTotal(total);
    return total;
  };

  const finishPendingRequest = () => {
    window.setTimeout(() => {
      state.pendingRequests = Math.max(0, state.pendingRequests - 1);
      refreshTotalFromTables();

      if (state.total > 0 && state.current < state.total) {
        animateLoadingCount();
        return;
      }

      tryInitialHide();
    }, 150);
  };

  const show = (options) => {
    if (document.body && document.body.dataset.loadingOverlay === "false") return;

    options = options || {};
    injectStyle();

    if (document.body) {
      createOverlay();
    }

    if (typeof options.message === "string") {
      state.message = options.message;
    }

    if (typeof options.current === "number") {
      state.current = options.current;
    }

    if (typeof options.total === "number") {
      state.total = options.total;
    }

    refreshTotalFromTables();
    render();

    const hasTable = !!document.querySelector(".datatable");
    const forced = options.force === true;
    const hasPendingWork = state.pendingRequests > 0 || state.pendingTables > 0;

    if (!forced && state.domReady && !hasPendingWork && hasTable && state.total <= 0) {
      return;
    }

    const overlay = getOverlay();
    if (!overlay) return;

    if (!state.active) {
      state.visibleFrom = Date.now();
    }

    state.active = true;
    overlay.classList.add("is-visible");
    document.body.classList.add(BODY_LOCK_CLASS);
  };

  const update = (current, total, message) => {
    if (typeof current === "number") {
      state.current = current;
    }

    if (typeof total === "number") {
      state.total = total;
    }

    if (typeof message === "string") {
      state.message = message;
    }

    render();
  };

  const hide = (force) => {
    const overlay = getOverlay();
    if (!overlay || !state.active) return;

    const elapsed = Date.now() - state.visibleFrom;
    const delay = force ? 0 : Math.max(0, MIN_VISIBLE_MS - elapsed);

    window.setTimeout(() => {
      if (!force && (state.pendingTables > 0 || state.pendingRequests > 0)) return;

      overlay.classList.remove("is-visible");
      document.body.classList.remove(BODY_LOCK_CLASS);
      state.active = false;
      state.initialTracking = false;
      if (state.progressWaitTimer) {
        window.clearTimeout(state.progressWaitTimer);
        state.progressWaitTimer = null;
      }
      if (state.countStepTimer) {
        window.clearTimeout(state.countStepTimer);
        state.countStepTimer = null;
      }
    }, delay);
  };

  const tryInitialHide = () => {
    if (!state.windowLoaded) return;
    if (state.pendingTables > 0 || state.pendingRequests > 0) return;
    if (state.countAnimationFrame) return;
    if (state.countStepTimer) return;

    refreshTotalFromTables();
    render();

    if (state.total > 0 && state.current < state.total) {
      animateLoadingCount();
      return;
    }

    hide(false);
  };

  const trackPromise = (promise, options) => {
    state.pendingRequests += 1;
    show(Object.assign({}, options, { force: true }));

    return Promise.resolve(promise).finally(() => {
      finishPendingRequest();
    });
  };

  const installFetchTracker = () => {
    if (!window.fetch || window.fetch.__pageLoadingOverlayWrapped) return;

    const originalFetch = window.fetch.bind(window);

    const wrappedFetch = function () {
      const args = Array.prototype.slice.call(arguments);
      const init = args[1] || {};
      const shouldTrack = state.initialTracking || init.pageLoadingOverlay === true;

      if (!shouldTrack) {
        return originalFetch.apply(null, args);
      }

      state.pendingRequests += 1;
      show({ force: true });

      return originalFetch.apply(null, args).finally(finishPendingRequest);
    };

    wrappedFetch.__pageLoadingOverlayWrapped = true;
    window.fetch = wrappedFetch;
  };

  const installDataTableTracker = () => {
    if (!window.jQuery) return;

    const $document = window.jQuery(document);

    $document.on("preInit.dt", function (event, settings) {
      state.pendingTables += 1;

      if (settings && countRenderableRows(window.jQuery(settings.nTable)) <= 0) {
        return;
      }

      show({ force: true });
    });

    $document.on("draw.dt init.dt", function () {
      refreshTotalFromTables();
      render();
    });

    $document.on("init.dt", function () {
      state.pendingTables = Math.max(0, state.pendingTables - 1);
      refreshTotalFromTables();

      if (state.total <= 0 && state.pendingRequests <= 0 && state.pendingTables <= 0) {
        hide(true);
        return;
      }

      tryInitialHide();
    });
  };

  const installDomObserver = () => {
    if (!window.MutationObserver || !document.body) return;

    state.observer = new MutationObserver(() => {
      const previousTotal = state.total;
      const total = refreshTotalFromTables();

      if (previousTotal <= 0 && total > 0) {
        state.current = 0;
        render();
      }

      if (state.domReady && state.active && total > previousTotal) {
        animateLoadingCount();
      }
    });

    state.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  };

  window.PageLoadingOverlay = {
    show,
    update,
    hide: () => hide(true),
    track: trackPromise,
  };

  injectStyle();
  createOverlay();
  show({ force: true, current: 0, total: 0 });
  installDomObserver();
  installFetchTracker();
  installDataTableTracker();

  document.addEventListener("DOMContentLoaded", () => {
    state.domReady = true;
    refreshTotalFromTables();

    if (state.total <= 0 && state.pendingRequests <= 0 && state.pendingTables <= 0) {
      hide(true);
      return;
    }

    state.current = 0;
    render();
    animateLoadingCount();
    window.setTimeout(() => hide(true), MAX_INITIAL_WAIT_MS);
  });

  window.addEventListener("load", () => {
    state.windowLoaded = true;
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    refreshTotalFromTables();
    tryInitialHide();
  });
})();
