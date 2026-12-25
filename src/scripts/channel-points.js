// src/scripts/channel-points.js

(function() {
    'use strict';

    const CLAIM_INTERVAL_MS = 5000;
    let claimTimer = null;

    function claimChannelPoints() {
        const claimBtn =
            document.querySelector('.community-points-summary > *:nth-child(2) button') ||
            document.querySelector('[aria-label="Claim Bonus"]') ||
            document.querySelector('[aria-label="Récupérer le bonus"]');

        if (claimBtn) {
            claimBtn.click();
            console.log('[TwitchNoAds] Points de chaîne récupérés !');
        }
    }

    // The timer only exists while the option is enabled
    function setEnabled(enabled) {
        clearInterval(claimTimer);
        claimTimer = enabled ? setInterval(claimChannelPoints, CLAIM_INTERVAL_MS) : null;
    }

    chrome.storage.local.get(['autoClaimPoints'], (data) => {
        setEnabled(data.autoClaimPoints ?? false);
    });

    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.autoClaimPoints) {
            setEnabled(changes.autoClaimPoints.newValue ?? false);
        }
    });

})();
