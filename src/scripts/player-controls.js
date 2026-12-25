// src/scripts/player-controls.js

(function() {
    'use strict';

    const REWIND_ID = 'tna-rewind-30s';
    const GO_LIVE_ID = 'tna-go-live';
    const STYLE_ID = 'tna-player-controls-styles';

    // Same bounds and step as the slider in the popup
    const MIN_DURATION = 10;
    const MAX_DURATION = 30;
    const DURATION_STEP = 5;
    const DEFAULT_DURATION = 30;
    const INJECT_THROTTLE_MS = 250;
    const POPOVER_HIDE_DELAY_MS = 250;

    // Positions of the speed slider, the first one being "no catch-up"
    const CATCH_UP_RATES = [1, 1.1, 1.2, 1.5, 2];
    const CATCH_UP_CHECK_MS = 250;
    // Buffer kept at the end of a catch-up: about what the player keeps on its own at the live edge
    const LIVE_BUFFER_SECONDS = 2.5;
    // Several times the length of a video segment (about 2s)
    const DELAY_WINDOW_MS = 8000;
    // Don't offer a catch-up for less than this
    const MIN_CATCH_UP_SECONDS = 1.5;
    // Seeking, pausing or stalling ends the catch-up, so that a wanted rewind is never cancelled
    const CATCH_UP_STOP_EVENTS = ['seeking', 'pause', 'waiting', 'emptied'];

    // In the language of the browser (_locales)
    const t = (key, value) => chrome.i18n.getMessage(key, value === undefined ? [] : [String(value)]);
    const LANG = t('lang');

    let rewindSeconds = DEFAULT_DURATION;

    const imgRewindUrl = chrome.runtime.getURL('src/assets/rewind.png');
    const imgLiveUrl = chrome.runtime.getURL('src/assets/live.png');

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
.tna-player-btn {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    margin: 0 2px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
    opacity: 0.8;
    transition: opacity 0.2s, background-color 0.2s, transform 0.1s;
}
.tna-player-btn:hover { opacity: 1; background: rgba(255, 255, 255, 0.15); }
.tna-player-btn.tna-pressed { opacity: 0.4; transform: scale(0.9); }
.tna-player-btn img { display: block; pointer-events: none; }
.tna-player-btn.tna-catching-up { opacity: 1; background: rgba(145, 71, 255, 0.35); }

/* Same colors as Twitch's own tooltips */
.tna-tooltip {
    position: absolute;
    z-index: 99999;
    padding: 3px 6px;
    border-radius: 4px;
    background: var(--color-background-tooltip, #ffffff);
    color: var(--color-text-tooltip, #0e0e10);
    font: 600 13px/1.4 Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif;
    white-space: nowrap;
    pointer-events: none;
}
.tna-tooltip:not(.tna-popover)::after {
    content: "";
    position: absolute;
    top: 100%;
    left: var(--tna-arrow-x, 50%);
    transform: translateX(-50%);
    border: 4px solid transparent;
    border-top-color: var(--color-background-tooltip, #ffffff);
    border-bottom: none;
}
/* Same look as the "Rewind" card of the extension popup (popup.css) */
.tna-tooltip.tna-popover {
    box-sizing: border-box;
    width: 220px;
    padding: 10px 12px;
    border: 1px solid rgba(145, 71, 255, 0.22);
    border-radius: 10px;
    background: #1c1928;
    color: #f0eeff;
    font: 500 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    pointer-events: auto;
    cursor: default;
}
.tna-slider-info { display: flex; justify-content: space-between; align-items: center; }
.tna-slider-val { color: #c084fc; font-weight: bold; }
.tna-slider {
    appearance: none;
    display: block;
    width: 100%;
    height: 6px;
    margin: 14px 0;
    border-radius: 3px;
    background: #12101a;
    outline: none;
    cursor: pointer;
}
.tna-slider::-webkit-slider-thumb {
    appearance: none;
    box-sizing: border-box;
    width: 16px;
    height: 16px;
    border: 2px solid #ffffff;
    border-radius: 50%;
    background: #9147ff;
    cursor: pointer;
    transition: transform 120ms ease, background 120ms ease;
}
.tna-slider::-webkit-slider-thumb:hover { transform: scale(1.15); background: #c084fc; }
.tna-slider:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgba(145, 71, 255, 0.5); }
.tna-slider-labels { display: flex; justify-content: space-between; color: #6b5f8a; font-size: 10px; }
`;
        (document.head || document.documentElement).appendChild(style);
    }

    // ── Tooltip / popover ──
    let activeTooltip = null;
    let tooltipTarget = null;
    let hideTimer = null;

    function rewindLabel() {
        return t('rewindBy', rewindSeconds);
    }

    // Must live inside the control bar: Twitch hides the bar as soon as the mouse
    // leaves its overlay, and anything outside the player is invisible in fullscreen.
    function getTooltipHost(targetElement) {
        return targetElement.closest('.player-controls')
            || targetElement.closest('.video-player')
            || document.body;
    }

    function showTooltip(targetElement, content, isPopover) {
        hideTooltip();

        const tooltip = document.createElement('div');
        tooltip.className = isPopover ? 'tna-tooltip tna-popover' : 'tna-tooltip';
        tooltip.append(content);

        const host = getTooltipHost(targetElement);
        host.appendChild(tooltip);

        // Center above the button, kept inside the host horizontally
        const rect = targetElement.getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();
        const parentRect = tooltip.offsetParent
            ? tooltip.offsetParent.getBoundingClientRect()
            : { top: 0, left: 0 };
        const buttonCenter = rect.left + rect.width / 2;
        const left = Math.max(host.getBoundingClientRect().left + 4, buttonCenter - tooltipRect.width / 2);

        tooltip.style.top = `${rect.top - parentRect.top - tooltipRect.height - 8}px`;
        tooltip.style.left = `${left - parentRect.left}px`;
        tooltip.style.setProperty('--tna-arrow-x', `${buttonCenter - left}px`);

        activeTooltip = tooltip;
        tooltipTarget = targetElement;
        return tooltip;
    }

    function cancelHide() {
        clearTimeout(hideTimer);
        hideTimer = null;
    }

    function hideTooltip() {
        cancelHide();
        if (activeTooltip) {
            activeTooltip.remove();
            activeTooltip = null;
            tooltipTarget = null;
        }
    }

    // Leaves time to move the mouse from the button to the popover
    function scheduleHide() {
        cancelHide();
        hideTimer = setTimeout(hideTooltip, POPOVER_HIDE_DELAY_MS);
    }

    function isPopoverOpen(btn) {
        return tooltipTarget === btn && activeTooltip.classList.contains('tna-popover');
    }

    function showPopover(btn, content) {
        const popover = showTooltip(btn, content, true);
        popover.addEventListener('mouseenter', cancelHide);
        popover.addEventListener('mouseleave', scheduleHide);
        // Twitch reacts to clicks on the player (pause, fullscreen) and hides the
        // control bar when an element inside it loses focus
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'focusin', 'focusout'].forEach(type => {
            popover.addEventListener(type, event => event.stopPropagation());
        });
        return popover;
    }

    // Title and value, slider, then one label per position
    function createSliderContent({ className, label, min, max, step, labels, onInput }) {
        const content = document.createDocumentFragment();

        const info = document.createElement('div');
        info.className = 'tna-slider-info';
        const title = document.createElement('span');
        title.className = 'tna-slider-title';
        const value = document.createElement('span');
        value.className = 'tna-slider-val';
        info.append(title, value);

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = `tna-slider ${className}`;
        slider.min = min;
        slider.max = max;
        slider.step = step;
        slider.setAttribute('aria-label', label);
        slider.addEventListener('input', () => onInput(Number(slider.value)));
        // While dragging, keep the mouse "inside" the slider so nothing gets hidden
        slider.addEventListener('pointerdown', event => slider.setPointerCapture(event.pointerId));
        // Give the keyboard back to the player so Twitch shortcuts still work
        slider.addEventListener('pointerup', () => slider.blur());

        const labelRow = document.createElement('div');
        labelRow.className = 'tna-slider-labels';
        labels.forEach(text => {
            const item = document.createElement('span');
            item.textContent = text;
            labelRow.append(item);
        });

        content.append(info, slider, labelRow);
        return content;
    }

    function showRewindPopover(btn) {
        if (isPopoverOpen(btn)) {
            cancelHide();
            return;
        }

        const labels = [];
        for (let seconds = MIN_DURATION; seconds <= MAX_DURATION; seconds += DURATION_STEP) {
            labels.push(`${seconds}s`);
        }
        const content = createSliderContent({
            className: 'tna-rewind-slider',
            label: t('rewindDuration'),
            min: MIN_DURATION,
            max: MAX_DURATION,
            step: DURATION_STEP,
            labels,
            onInput: setDuration
        });
        // Before showing it: its position depends on its final height
        renderPopover(content);

        showPopover(btn, content).addEventListener('wheel', onWheel, { passive: false });
    }

    // ── Rewind duration ──
    function renderDuration() {
        const btn = document.getElementById(REWIND_ID);
        if (btn) btn.setAttribute('aria-label', rewindLabel());
        if (activeTooltip) renderPopover(activeTooltip);
    }

    function renderPopover(root) {
        const slider = root.querySelector('.tna-rewind-slider');
        if (!slider) return;
        root.querySelector('.tna-slider-title').textContent = t('rewind');
        root.querySelector('.tna-slider-val').textContent = `${rewindSeconds}s`;
        slider.value = rewindSeconds;
        slider.setAttribute('aria-valuetext', t('secondsValue', rewindSeconds));
    }

    function setDuration(seconds) {
        if (seconds === rewindSeconds) return;
        rewindSeconds = seconds;
        renderDuration();
        // Shared with the popup slider and the other Twitch tabs
        chrome.storage.local.set({ rewindDuration: seconds });
    }

    let lastWheelTime = 0;

    function onWheel(event) {
        event.preventDefault();
        event.stopPropagation();
        // A trackpad sends dozens of events per gesture
        if (event.deltaY === 0 || event.timeStamp - lastWheelTime < 80) return;
        lastWheelTime = event.timeStamp;

        const next = rewindSeconds + (event.deltaY < 0 ? DURATION_STEP : -DURATION_STEP);
        setDuration(Math.min(MAX_DURATION, Math.max(MIN_DURATION, next)));
    }

    // ── Smooth catch-up ──
    // Video being sped up, null when there is no catch-up in progress
    let catchUpVideo = null;
    let catchUpRate = 1;
    let catchUpTimer = null;
    let leadSamples = [];

    // Seconds between the playback position and the live edge
    function getLiveDelay(video) {
        const { buffered } = video;
        return buffered.length === 0 ? 0 : buffered.end(buffered.length - 1) - video.currentTime;
    }

    // The live edge moves forward one segment at a time, so the raw delay keeps going up
    // and down. Compared to the clock, its lowest recent position moves steadily.
    function getSteadyDelay(video) {
        const now = performance.now();
        leadSamples.push({ time: now, lead: getLiveDelay(video) + video.currentTime - now / 1000 });
        leadSamples = leadSamples.filter(sample => now - sample.time <= DELAY_WINDOW_MS);
        return Math.min(...leadSamples.map(sample => sample.lead)) + now / 1000 - video.currentTime;
    }

    function canCatchUp(video) {
        // A replay is buffered ahead too, but has no live edge: its duration is known
        return video.duration === Infinity
            && !video.paused
            && getLiveDelay(video) > LIVE_BUFFER_SECONDS + MIN_CATCH_UP_SECONDS;
    }

    // The Twitch player regularly sets its own playback rate
    function holdCatchUpRate() {
        // The browser rounds the rate: a strict comparison would loop forever
        if (Math.abs(catchUpVideo.playbackRate - catchUpRate) > 0.001) {
            catchUpVideo.playbackRate = catchUpRate;
        }
    }

    function checkCatchUp() {
        if (!catchUpVideo.isConnected || getLiveDelay(catchUpVideo) <= LIVE_BUFFER_SECONDS) {
            stopCatchUp();
        } else {
            renderCatchUp();
        }
    }

    function startCatchUp(video, rate) {
        catchUpVideo = video;
        catchUpRate = rate;
        leadSamples = [];
        video.addEventListener('ratechange', holdCatchUpRate);
        CATCH_UP_STOP_EVENTS.forEach(type => video.addEventListener(type, stopCatchUp));
        catchUpTimer = setInterval(checkCatchUp, CATCH_UP_CHECK_MS);
        holdCatchUpRate();
        renderCatchUp();
    }

    function endCatchUp() {
        const video = catchUpVideo;
        catchUpVideo = null;
        clearInterval(catchUpTimer);
        video.removeEventListener('ratechange', holdCatchUpRate);
        CATCH_UP_STOP_EVENTS.forEach(type => video.removeEventListener(type, stopCatchUp));
        video.playbackRate = 1;
        renderCatchUp();
    }

    // Also closes the popover, whose content no longer applies
    function stopCatchUp() {
        if (!catchUpVideo) return;
        endCatchUp();
        const btn = document.getElementById(GO_LIVE_ID);
        if (btn && isPopoverOpen(btn)) hideTooltip();
    }

    // Starts the catch-up, changes its speed, or ends it
    function setCatchUpRate(rate) {
        const video = document.querySelector('video');
        if (rate === 1) {
            if (catchUpVideo) endCatchUp();
        } else if (catchUpVideo) {
            catchUpRate = rate;
            holdCatchUpRate();
        } else if (video) {
            startCatchUp(video, rate);
        }
        renderCatchUp();
    }

    function renderCatchUp() {
        const btn = document.getElementById(GO_LIVE_ID);
        if (btn) btn.classList.toggle('tna-catching-up', catchUpVideo !== null);
        if (activeTooltip) renderLivePopover(activeTooltip);
    }

    function formatDuration(seconds) {
        const minutes = Math.floor(seconds / 60);
        const rest = String(seconds % 60);
        return minutes > 0 ? `${minutes} min ${rest.padStart(2, '0')}` : `${rest} s`;
    }

    function formatRate(rate) {
        return t('playbackRate', rate.toLocaleString(LANG));
    }

    function renderLivePopover(root) {
        const slider = root.querySelector('.tna-rate-slider');
        const video = catchUpVideo || document.querySelector('video');
        if (!slider || !video) return;

        const title = root.querySelector('.tna-slider-title');
        const value = root.querySelector('.tna-slider-val');
        if (catchUpVideo) {
            const remaining = Math.max(0, getSteadyDelay(video) - LIVE_BUFFER_SECONDS);
            title.textContent = t('liveIn', formatDuration(Math.round(remaining / (catchUpRate - 1))));
            value.textContent = formatRate(catchUpRate);
        } else {
            title.textContent = t('catchUp');
            value.textContent = `-${Math.round(getLiveDelay(video))}s`;
        }
        const rate = catchUpVideo ? catchUpRate : 1;
        slider.value = CATCH_UP_RATES.indexOf(rate);
        slider.setAttribute('aria-valuetext', formatRate(rate));
    }

    function showLivePopover(btn) {
        if (isPopoverOpen(btn)) {
            cancelHide();
            return;
        }

        const video = document.querySelector('video');
        if (!catchUpVideo && !(video && canCatchUp(video))) {
            showTooltip(btn, t('goLive'), false);
            return;
        }

        const content = createSliderContent({
            className: 'tna-rate-slider',
            label: t('catchUpSpeed'),
            min: 0,
            max: CATCH_UP_RATES.length - 1,
            step: 1,
            labels: CATCH_UP_RATES.map(formatRate),
            onInput: index => setCatchUpRate(CATCH_UP_RATES[index])
        });
        // Before showing it: its position depends on its final height
        renderLivePopover(content);
        showPopover(btn, content);
    }

    // ── Buttons ──
    function createButton(id, label, imgUrl, imgSize, onClick) {
        const btn = document.createElement('button');
        btn.id = id;
        btn.type = 'button';
        btn.className = 'tna-player-btn';
        btn.setAttribute('aria-label', label);

        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = '';
        img.width = imgSize;
        img.height = imgSize;
        btn.appendChild(img);

        btn.addEventListener('click', () => {
            const video = document.querySelector('video');
            if (!video || onClick(video) === false) return;
            btn.classList.add('tna-pressed');
            setTimeout(() => btn.classList.remove('tna-pressed'), 150);
        });

        return btn;
    }

    function createRewindButton() {
        const btn = createButton(REWIND_ID, rewindLabel(), imgRewindUrl, 17, video => {
            video.currentTime -= rewindSeconds;
        });
        btn.addEventListener('mouseenter', () => showRewindPopover(btn));
        btn.addEventListener('mouseleave', scheduleHide);
        btn.addEventListener('wheel', onWheel, { passive: false });
        return btn;
    }

    function createLiveButton() {
        const btn = createButton(GO_LIVE_ID, t('goLive'), imgLiveUrl, 20, video => {
            if (video.buffered.length === 0) return false;
            video.currentTime = video.buffered.end(video.buffered.length - 1);
            hideTooltip();
        });
        btn.classList.toggle('tna-catching-up', catchUpVideo !== null);
        btn.addEventListener('mouseenter', () => showLivePopover(btn));
        btn.addEventListener('mouseleave', () => isPopoverOpen(btn) ? scheduleHide() : hideTooltip());
        return btn;
    }

    function injectButtons() {
        // Nothing to do in the vast majority of calls
        const existingRewind = document.getElementById(REWIND_ID);
        const existingLive = document.getElementById(GO_LIVE_ID);
        if (existingRewind && existingLive) return;

        // Twitch removed the hovered button: no mouseleave will ever fire
        hideTooltip();

        const controls = document.querySelector('.player-controls__left-control-group');
        if (!controls) return;

        injectStyles();

        // Insert between Play and Volume, or at the end if Volume is not found
        let anchor = controls.querySelector('[data-a-target="player-mute-unmute-button"]');
        while (anchor && anchor.parentNode !== controls) {
            anchor = anchor.parentNode;
        }

        controls.insertBefore(existingRewind || createRewindButton(), anchor);
        controls.insertBefore(existingLive || createLiveButton(), anchor);
    }

    // The chat mutates the page constantly: group the checks instead of running
    // one per mutation. A throttle, not a debounce, so a busy chat can't starve it.
    let injectTimer = null;

    function scheduleInject() {
        if (injectTimer !== null) return;
        injectTimer = setTimeout(() => {
            injectTimer = null;
            injectButtons();
        }, INJECT_THROTTLE_MS);
    }

    new MutationObserver(scheduleInject).observe(document.body, {
        childList: true,
        subtree: true
    });

    chrome.storage.local.get(['rewindDuration'], (data) => {
        rewindSeconds = data.rewindDuration ?? DEFAULT_DURATION;
        renderDuration();
    });

    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.rewindDuration) {
            rewindSeconds = changes.rewindDuration.newValue ?? DEFAULT_DURATION;
            renderDuration();
        }
    });

    injectButtons();

})();
