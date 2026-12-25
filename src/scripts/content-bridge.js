// chrome.i18n does not exist in the MAIN world: leave the translated texts on <html>,
// before the page starts, for video-swap.js (ad badge) and latency-display.js
Object.assign(document.documentElement.dataset, {
    tnaLang: chrome.i18n.getMessage('lang'),
    tnaAdBypass: chrome.i18n.getMessage('adBypass'),
    tnaLatencyValue: chrome.i18n.getMessage('latencyValue', ['{value}'])
});

window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    if (event.data && event.data.type === 'TNA_AD_TIME_SAVED' && event.data.seconds > 0) {
        const seconds = event.data.seconds;
        // One tab at a time, otherwise two tabs could overwrite each other's total
        navigator.locks.request('tna-ad-time', async () => {
            const { adSecondsSaved = 0 } = await chrome.storage.local.get('adSecondsSaved');
            await chrome.storage.local.set({ adSecondsSaved: adSecondsSaved + seconds });
        });
    }

    // Handshake for background saver setting
    if (event.data && event.data.type === 'TNA_GET_BG_SAVER_SETTING') {
        chrome.storage.local.get(['autoBackgroundSaver'], (data) => {
            const enabled = data.autoBackgroundSaver ?? false;
            window.postMessage({ type: 'TNA_BG_SAVER_SETTING', enabled: enabled }, '*');
        });
    }

    // Handshake for the player repair setting
    if (event.data && event.data.type === 'TNA_GET_PLAYER_REPAIR_SETTING') {
        chrome.storage.local.get(['autoRepairPlayer'], (data) => {
            window.postMessage({ type: 'TNA_PLAYER_REPAIR_SETTING', enabled: data.autoRepairPlayer ?? true }, '*');
        });
    }

    // Handshake for the latency display setting
    if (event.data && event.data.type === 'TNA_GET_LATENCY_SETTING') {
        chrome.storage.local.get(['showLatency'], (data) => {
            window.postMessage({ type: 'TNA_LATENCY_SETTING', enabled: data.showLatency ?? true }, '*');
        });
    }
});

// Listen to storage changes to update the MAIN world in real time
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.autoRepairPlayer) {
        window.postMessage({ type: 'TNA_PLAYER_REPAIR_SETTING', enabled: changes.autoRepairPlayer.newValue ?? true }, '*');
    }
    if (namespace === 'local' && changes.showLatency) {
        window.postMessage({ type: 'TNA_LATENCY_SETTING', enabled: changes.showLatency.newValue ?? true }, '*');
    }
});

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.autoBackgroundSaver) {
        const enabled = changes.autoBackgroundSaver.newValue ?? false;
        autoBackgroundSaverEnabled = enabled;
        window.postMessage({ type: 'TNA_BG_SAVER_SETTING', enabled: enabled }, '*');
    }
});

// Cache setting value to respond quickly
let autoBackgroundSaverEnabled = false;
chrome.storage.local.get(['autoBackgroundSaver'], (data) => {
    autoBackgroundSaverEnabled = data.autoBackgroundSaver ?? false;
});

// Listener for visibility changes in ISOLATED world (immune to page script hijacking)
let lastState = 'visible';

function triggerStateChange(state) {
    if (lastState === state) return;
    lastState = state;

    if (!autoBackgroundSaverEnabled) return;

    window.postMessage({ type: 'TNA_VISIBILITY_CHANGE', state: state }, '*');
}

document.addEventListener('visibilitychange', () => {
    triggerStateChange(document.visibilityState);
});

window.addEventListener('blur', () => {
    setTimeout(() => {
        if (document.visibilityState === 'hidden') {
            triggerStateChange('hidden');
        }
    }, 100);
});

window.addEventListener('focus', () => {
    if (document.visibilityState === 'visible') {
        triggerStateChange('visible');
    }
});
