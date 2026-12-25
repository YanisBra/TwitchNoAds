// src/scripts/top-nav-settings.js
// Button in the Twitch top bar that opens the extension popup inside the page.

(function() {
    'use strict';

    const CONTAINER_ID = 'tna-top-nav-settings';
    const PANEL_ID = 'tna-settings-panel';
    const STYLE_ID = 'tna-top-nav-styles';
    const LABEL = chrome.i18n.getMessage('settingsLabel');
    const INJECT_THROTTLE_MS = 250;
    const PANEL_MARGIN = 8;

    const USER_MENU_SELECTOR = '[data-a-target="user-menu-toggle"]';
    const ICON_ROW_SELECTOR = `.top-nav__menu > *:has(${USER_MENU_SELECTOR})`;

    const popupUrl = chrome.runtime.getURL('src/popup/popup.html');
    const popupOrigin = new URL(popupUrl).origin;

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
#${CONTAINER_ID} {
    position: relative;
    display: flex;
    align-items: center;
    flex-shrink: 0;
    order: 1;
    margin: 0 4px;
}
/* Keep the "ad-free" button (matched by its icon) and the avatar on the right,
   even though Twitch loads them after our button */
.top-nav__menu > *:has(> #${CONTAINER_ID}) > *:has(svg path[d^="M2 19V5h17"]),
.top-nav__menu > *:has(> #${CONTAINER_ID}) > *:has(${USER_MENU_SELECTOR}) {
    order: 2;
}
.tna-nav-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--color-fill-button-icon, #efeff1);
    cursor: pointer;
}
.tna-nav-btn:hover,
.tna-nav-btn[aria-expanded="true"] { background: var(--color-background-button-text-hover, rgba(83, 83, 95, 0.48)); }
.tna-nav-btn:focus-visible { outline: 2px solid #9147ff; }
.tna-nav-btn svg { display: block; pointer-events: none; }

/* Same colors as Twitch's own tooltips */
.tna-nav-tooltip {
    position: absolute;
    top: calc(100% + 6px);
    left: 50%;
    z-index: 99999;
    transform: translateX(-50%);
    padding: 3px 6px;
    border-radius: 4px;
    background: var(--color-background-tooltip, #ffffff);
    color: var(--color-text-tooltip, #0e0e10);
    font: 600 13px/1.4 Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif;
    white-space: nowrap;
    pointer-events: none;
    visibility: hidden;
}
.tna-nav-btn:hover + .tna-nav-tooltip,
.tna-nav-btn:focus-visible + .tna-nav-tooltip { visibility: visible; }
.tna-nav-btn[aria-expanded="true"] + .tna-nav-tooltip { visibility: hidden; }

#${PANEL_ID} {
    position: fixed;
    z-index: 99999;
    width: 320px;
    height: 560px;
    border: 1px solid rgba(145, 71, 255, 0.22);
    border-radius: 10px;
    background: #12101a;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    // ── Panel ──
    // The popup page itself, in an iframe: every setting added to the popup shows up here too
    function getButton() {
        return document.querySelector(`#${CONTAINER_ID} button`);
    }

    function placePanel() {
        const panel = document.getElementById(PANEL_ID);
        const btn = getButton();
        if (!panel || !btn) return;

        const rect = btn.getBoundingClientRect();
        const width = panel.offsetWidth;
        const centered = rect.left + rect.width / 2 - width / 2;
        const maxLeft = document.documentElement.clientWidth - width - PANEL_MARGIN;
        const top = rect.bottom + PANEL_MARGIN;

        panel.style.left = `${Math.max(PANEL_MARGIN, Math.min(centered, maxLeft))}px`;
        panel.style.top = `${top}px`;
        // Scrolls inside the panel when the window is too short
        panel.style.maxHeight = `${window.innerHeight - top - PANEL_MARGIN}px`;
    }

    function openPanel() {
        const panel = document.createElement('iframe');
        panel.id = PANEL_ID;
        panel.title = LABEL;
        panel.allow = 'clipboard-write';
        panel.src = popupUrl;
        document.body.appendChild(panel);
        placePanel();

        getButton()?.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', onOutsidePointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('resize', placePanel);
        window.addEventListener('message', onPanelMessage);
    }

    function closePanel() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) return;
        panel.remove();

        getButton()?.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', onOutsidePointerDown, true);
        document.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('resize', placePanel);
        window.removeEventListener('message', onPanelMessage);
    }

    function togglePanel() {
        if (document.getElementById(PANEL_ID)) closePanel();
        else openPanel();
    }

    function onOutsidePointerDown(event) {
        // The button closes the panel by itself
        if (event.target.closest?.(`#${CONTAINER_ID}`)) return;
        closePanel();
    }

    function onKeyDown(event) {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        closePanel();
    }

    // Sent by popup.js
    function onPanelMessage(event) {
        const panel = document.getElementById(PANEL_ID);
        if (!panel || event.origin !== popupOrigin || event.source !== panel.contentWindow) return;

        if (event.data?.type === 'TNA_POPUP_HEIGHT') {
            // + the borders of the panel
            panel.style.height = `${event.data.height + 2}px`;
        } else if (event.data?.type === 'TNA_POPUP_CLOSE') {
            closePanel();
            getButton()?.focus();
        }
    }

    // ── Button ──
    function createContainer() {
        const container = document.createElement('div');
        container.id = CONTAINER_ID;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tna-nav-btn';
        btn.setAttribute('aria-label', LABEL);
        btn.setAttribute('aria-expanded', 'false');
        // The popup logo, crossed out
        btn.innerHTML = `
<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
  <mask id="tna-nav-mask"><rect width="24" height="24" fill="#fff"/><path d="M1 1l22 22" stroke="#000" stroke-width="6"/></mask>
  <path mask="url(#tna-nav-mask)" fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/>
  <path d="M2 2l20 20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
</svg>`;
        btn.addEventListener('click', togglePanel);

        const tooltip = document.createElement('div');
        tooltip.className = 'tna-nav-tooltip';
        tooltip.setAttribute('aria-hidden', 'true');
        tooltip.textContent = LABEL;

        container.append(btn, tooltip);
        return container;
    }

    function injectButton() {
        // Nothing to do in the vast majority of calls
        if (document.getElementById(CONTAINER_ID)) return;

        // Twitch removed the button the panel was attached to
        closePanel();

        const iconRow = document.querySelector(ICON_ROW_SELECTOR);
        if (!iconRow) return;

        injectStyles();
        iconRow.appendChild(createContainer());
    }

    // The chat mutates the page constantly: group the checks (throttle, not debounce)
    let injectTimer = null;

    function scheduleInject() {
        if (injectTimer !== null) return;
        injectTimer = setTimeout(() => {
            injectTimer = null;
            injectButton();
        }, INJECT_THROTTLE_MS);
    }

    new MutationObserver(scheduleInject).observe(document.body, {
        childList: true,
        subtree: true
    });

    injectButton();

})();
