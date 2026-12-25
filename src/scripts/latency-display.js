// src/scripts/latency-display.js
// Shows the live latency in place of the chat input placeholder.
// Reads it straight from the player: no need to open Twitch's "Video Stats" overlay.

(function() {
    'use strict';

    const STYLE_ID = 'tna-latency-styles';
    const ACTIVE_CLASS = 'tna-latency';
    const UPDATE_INTERVAL_MS = 1000;

    let updateTimer = null;
    let cachedPlayer = null;

    // Drawn over the native placeholder rather than replacing its text: React keeps
    // ownership of the node, and the native text comes back as soon as the class is gone.
    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
.chat-input.${ACTIVE_CLASS} .chat-wysiwyg-input__placeholder { visibility: hidden; }
.chat-input.${ACTIVE_CLASS} .chat-wysiwyg-input__placeholder::after {
    content: var(--tna-latency);
    visibility: visible;
    position: absolute;
    inset: 0;
    padding: inherit;
    white-space: nowrap;
}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    function findReactNode(root, constraint) {
        if (root.stateNode && constraint(root.stateNode)) {
            return root.stateNode;
        }
        let node = root.child;
        while (node) {
            const result = findReactNode(node, constraint);
            if (result) return result;
            node = node.sibling;
        }
        return null;
    }

    function getPlayer() {
        // Walk the React tree only when the known player is gone
        if (cachedPlayer?.getHTMLVideoElement?.()?.isConnected) return cachedPlayer;
        cachedPlayer = null;

        if (!document.querySelector('video')) return null;
        const root = document.querySelector('#root');
        const containerName = root && Object.keys(root).find(key => key.startsWith('__reactContainer'));
        const reactRoot = containerName ? root[containerName] : root?._reactRootContainer?._internalRoot?.current;
        if (!reactRoot) return null;

        const node = findReactNode(reactRoot, n => n.setPlayerActive && n.props?.mediaPlayerInstance);
        const instance = node?.props.mediaPlayerInstance;
        cachedPlayer = instance?.playerInstance ?? instance ?? null;
        return cachedPlayer;
    }

    // Returns null when there is no live stream playing
    function readLatency() {
        const player = getPlayer();
        if (typeof player?.getLiveLatency !== 'function') return null;

        const state = player.getState();
        if (state !== 'Playing' && state !== 'Buffering') return null;

        const latency = player.getLiveLatency();
        if (!Number.isFinite(latency) || latency <= 0) return null;

        // The measure is outdated for a few seconds after a rewind, but the delay
        // can't be shorter than what is already downloaded
        return Math.max(latency, player.getBufferDuration());
    }

    function clearDisplay() {
        document.querySelectorAll(`.${ACTIVE_CLASS}`).forEach(el => {
            el.classList.remove(ACTIVE_CLASS);
            el.style.removeProperty('--tna-latency');
        });
    }

    function update() {
        if (document.hidden) return;
        const chatInput = document.querySelector('.chat-input');
        if (!chatInput) return;

        let latency = null;
        try {
            latency = readLatency();
        } catch (error) {
            // Player being destroyed (channel change): look it up again next time
            cachedPlayer = null;
        }

        if (latency === null) {
            clearDisplay();
            return;
        }
        // Texts set by content-bridge.js, in the language of the browser
        const { tnaLang = 'en', tnaLatencyValue = 'Latency: {value} s' } = document.documentElement.dataset;
        const value = latency.toLocaleString(tnaLang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        chatInput.style.setProperty('--tna-latency', `"${tnaLatencyValue.replace('{value}', value)}"`);
        chatInput.classList.add(ACTIVE_CLASS);
    }

    // The timer only exists while the option is enabled
    function setEnabled(enabled) {
        clearInterval(updateTimer);
        updateTimer = null;
        if (enabled) {
            injectStyles();
            update();
            updateTimer = setInterval(update, UPDATE_INTERVAL_MS);
        } else {
            clearDisplay();
            cachedPlayer = null;
        }
    }

    window.addEventListener('message', (event) => {
        if (event.source === window && event.data?.type === 'TNA_LATENCY_SETTING') {
            setEnabled(event.data.enabled);
        }
    });

    // Request initial setting on load
    window.postMessage({ type: 'TNA_GET_LATENCY_SETTING' }, '*');

})();
