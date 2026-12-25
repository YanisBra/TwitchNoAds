// src/scripts/ad-time-tracker.js
// Measures how long the bypassed ads would have lasted, from the durations Twitch declares in its playlists.
// The badge can't be used for that: its marker stays about 30 s in the playlist after the ad is over.
// Must run before video-swap.js, which builds its own Worker on top of this one. Nothing to patch there,
// so update.ps1 and update.sh can keep replacing that file.

(function() {
    'use strict';

    const MESSAGE_KEY = 'TnaAdTime';

    // Runs inside the player worker: only reads the playlists going through fetch, never changes them
    function observePlaylists(messageKey) {
        const AD_ID_REGEX = /ID="(stitched-ad-[^"]+)"/;
        const MAX_POLL_GAP_MS = 10000;
        // The main playlist is read every 2 s, even while a backup is playing
        const SESSION_TIMEOUT_MS = 5000;

        const realFetch = self.fetch;
        const knownAds = new Set();
        let channel = null;
        // The bypass also opens backup streams, which can have their own ads: only follow the main one
        let mainSession = null;
        let lastPollAt = 0;
        // Current ad break, in seconds
        let adBreak = null;

        // Each report is written to the storage: group them by second while the ad is running
        function credit(target, minSeconds) {
            const seconds = target - adBreak.credited;
            if (seconds <= minSeconds) return;
            adBreak.credited = target;
            self.postMessage({ key: messageKey, seconds });
        }

        function readPlaylist(text) {
            const session = text.match(/X-TV-TWITCH-SESSIONID="([^"]+)"/)?.[1];
            if (!session) return;

            const now = Date.now();
            const gap = now - lastPollAt;
            const hasAds = text.includes('stitched-ad');
            if (session !== mainSession) {
                if (!hasAds || (mainSession && gap < SESSION_TIMEOUT_MS)) return;
                mainSession = session;
                // The site can drop a session it has just opened: the next one takes over the same break
                if (adBreak) {
                    adBreak.ids.forEach(id => knownAds.delete(id));
                    adBreak = { ...adBreak, ids: [], total: 0 };
                }
            }
            lastPollAt = now;

            const isPolling = gap < MAX_POLL_GAP_MS;
            if (adBreak && isPolling) adBreak.elapsed += gap / 1000;

            for (const line of hasAds ? text.split('\n') : []) {
                if (!line.startsWith('#EXT-X-DATERANGE')) continue;
                const id = line.match(AD_ID_REGEX)?.[1];
                const duration = parseFloat(line.match(/[:,]DURATION=([\d.]+)/)?.[1]);
                if (!id || !(duration > 0) || knownAds.has(id)) continue;
                knownAds.add(id);
                adBreak ??= { ids: [], total: 0, elapsed: 0, credited: 0 };
                adBreak.ids.push(id);
                adBreak.total += duration;
            }
            if (!adBreak) return;

            const lastSegment = text.slice(text.lastIndexOf('#EXTINF')).split('\n')[0];
            if (hasAds && !lastSegment.includes(',live')) {
                // Leaving in the middle of an ad only counts what has already gone by
                credit(Math.min(adBreak.elapsed, adBreak.total), 1);
            } else {
                if (isPolling) credit(adBreak.total, 0);
                adBreak = null;
            }
        }

        self.fetch = async function(url, options) {
            const response = await realFetch(url, options);
            try {
                const path = String(url?.url ?? url).split('?')[0].trimEnd();
                if (response.ok && path.endsWith('.m3u8')) {
                    const requested = path.match(/\/channel\/hls\/([^/]+)\.m3u8$/)?.[1];
                    if (!requested) {
                        response.clone().text().then(readPlaylist).catch(() => {});
                    } else if (requested !== channel) {
                        channel = requested;
                        mainSession = null;
                        adBreak = null;
                    }
                }
            } catch {}
            return response;
        };
    }

    function wrapScript(url, options) {
        if (!String(url).startsWith('blob:') || options?.type === 'module') return url;
        const source = `(${observePlaylists})(${JSON.stringify(MESSAGE_KEY)});\nimportScripts(${JSON.stringify(String(url))});`;
        return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    }

    function onWorkerMessage(event) {
        if (event.data?.key !== MESSAGE_KEY) return;
        // Not meant for the player
        event.stopImmediatePropagation();
        window.postMessage({ type: 'TNA_AD_TIME_SAVED', seconds: event.data.seconds }, '*');
    }

    // video-swap.js drops any Worker whose source contains the site's name: keep it out of this class
    window.Worker = class Worker extends window.Worker {
        constructor(url, options) {
            super(wrapScript(url, options), options);
            this.addEventListener('message', onWorkerMessage);
        }
    };
})();
