// src/scripts/player-repair.js
// Reloads the live player when it shows an error or stays frozen, then resumes at the live edge.
// Uses the same reload as the ad bypass (video-swap.js), whose state survives it.

(function() {
    'use strict';

    const CHECK_INTERVAL_MS = 2000;
    // Twitch sometimes recovers by itself: leave it a chance first
    const ERROR_DELAY_MS = 3000;
    const FROZEN_DELAY_MS = 10000;
    // The ad bypass reloads the player on its own when an ad starts and ends
    const FROZEN_DELAY_DURING_AD_MS = 20000;
    // Wait after each reload before trying again. After the last one, give up.
    const RETRY_DELAYS_MS = [15000, 30000, 60000, 120000, 120000];
    // Playback must last this long before the attempts start again from zero
    const HEALTHY_DELAY_MS = 30000;
    // "(Erreur 2000)", "(Error #2000)"... Other overlays (mature content, subscribers only) have no code
    const ERROR_CODE_REGEX = /[(（][^()（）]*\b[1-9]000\b[^()（）]*[)）]/;

    // video-swap.js makes document.hidden always false: read the real value
    const realHidden = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')?.get;

    let checkTimer = null;
    let cached = null;
    let channel = null;
    let lastCheckAt = 0;

    let lastTime = null;
    let timeChangedAt = 0;
    let lastFrames = null;
    let framesChangedAt = 0;
    let errorSince = null;
    let healthySince = null;

    let attempts = 0;
    let nextAttemptAt = 0;
    // True from a reload until the video actually moves again
    let recovering = false;
    let reloading = false;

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

    function findPlayer() {
        if (!document.querySelector('video')) return null;
        const root = document.querySelector('#root');
        const containerName = root && Object.keys(root).find(key => key.startsWith('__reactContainer'));
        const reactRoot = containerName ? root[containerName] : root?._reactRootContainer?._internalRoot?.current;
        if (!reactRoot) return null;

        const instance = findReactNode(reactRoot, n => n.setPlayerActive && n.props?.mediaPlayerInstance)?.props.mediaPlayerInstance;
        const source = findReactNode(reactRoot, n => n.setSrc && n.setInitialPlaybackSettings);
        const player = instance?.playerInstance ?? instance;
        return player && source ? { player, source } : null;
    }

    function getPlayer() {
        // Walk the React tree only when the known player is gone
        if (!cached?.player.getHTMLVideoElement?.()?.isConnected) cached = findPlayer();
        return cached;
    }

    // Forget what was measured, not the attempts already made
    function restartMeasures(now) {
        lastTime = null;
        lastFrames = null;
        timeChangedAt = now;
        framesChangedAt = now;
        errorSince = null;
        healthySince = null;
    }

    function resetAll(now) {
        restartMeasures(now);
        attempts = 0;
        nextAttemptAt = 0;
        recovering = false;
    }

    function hasError(video) {
        const root = video.closest('.video-player') || document;
        return [...root.querySelectorAll('.content-overlay-gate')].some(gate => ERROR_CODE_REGEX.test(gate.textContent));
    }

    function isBypassingAd() {
        return document.querySelector('.player-adblock-notice')?.style.opacity === '1';
    }

    // Sound keeps playing but the picture is stuck. Browsers stop decoding hidden videos,
    // and audio-only quality has no picture at all.
    function updateFrames(player, now) {
        const quality = player.getQuality?.();
        const hasPicture = !/audio/i.test(`${quality?.group} ${quality?.name}`);
        const frames = player.getDecodedFrames?.();
        const hidden = realHidden ? realHidden.call(document) : false;
        if (hidden || !hasPicture || !Number.isFinite(frames) || frames !== lastFrames) {
            lastFrames = frames;
            framesChangedAt = now;
        }
    }

    // Returns why the player needs a reload, or null
    function diagnose({ player, source }, now) {
        const video = player.getHTMLVideoElement();

        if (hasError(video)) {
            healthySince = null;
            errorSince ??= now;
            return now - errorSince >= ERROR_DELAY_MS ? 'erreur' : null;
        }
        errorSince = null;

        if (player.getState() === 'Ended' || video.ended || source.props.userTriggeredPause) {
            resetAll(now);
            return null;
        }

        if (player.isPaused()) {
            // Our reload never started playing, otherwise a pause is always wanted
            if (recovering) return 'rechargement sans effet';
            restartMeasures(now);
            return null;
        }

        updateFrames(player, now);

        // Any change counts, including a rewind
        const time = video.currentTime;
        if (time !== lastTime) {
            const moving = lastTime !== null && time > lastTime;
            lastTime = time;
            timeChangedAt = now;
            if (moving && now - framesChangedAt < CHECK_INTERVAL_MS * 2) {
                recovering = false;
                healthySince ??= now;
                if (now - healthySince >= HEALTHY_DELAY_MS) {
                    attempts = 0;
                    nextAttemptAt = 0;
                }
            }
        }

        const frozenFor = now - Math.min(timeChangedAt, framesChangedAt);
        if (frozenFor >= CHECK_INTERVAL_MS * 2) healthySince = null;
        return frozenFor >= (isBypassingAd() ? FROZEN_DELAY_DURING_AD_MS : FROZEN_DELAY_MS) ? 'image figée' : null;
    }

    async function reload(reason, now) {
        // The page may have replaced the player since the last lookup
        cached = findPlayer();
        const source = cached?.source;
        if (source?.props.content?.type !== 'live' || source.props.userTriggeredPause) return;

        nextAttemptAt = now + RETRY_DELAYS_MS[attempts];
        attempts++;
        console.log(`[TwitchNoAds] Lecteur bloqué (${reason}) : rechargement ${attempts}/${RETRY_DELAYS_MS.length}`);

        reloading = true;
        recovering = true;
        try {
            await source.setSrc({ isNewMediaPlayerInstance: true, refreshAccessToken: true });
            // Paused by the user, or another channel opened, while it was loading
            if (!source.props.userTriggeredPause && source.props.content?.channelLogin === channel) {
                cached.player.play();
            }
        } finally {
            reloading = false;
            restartMeasures(Date.now());
        }
    }

    function check() {
        if (reloading) return;
        const now = Date.now();
        const wasSuspended = now - lastCheckAt > CHECK_INTERVAL_MS * 3;
        lastCheckAt = now;

        const current = getPlayer();
        const content = current?.source.props.content;
        if (content?.type !== 'live' || current.source.props.isPlaybackRestricted) {
            channel = null;
            resetAll(now);
            return;
        }
        if (content.channelLogin !== channel) {
            channel = content.channelLogin;
            resetAll(now);
        }
        // Computer waking up, or no network: a reload would be useless for now
        if (wasSuspended || !navigator.onLine) {
            restartMeasures(now);
            return;
        }

        const reason = diagnose(current, now);
        if (reason && attempts < RETRY_DELAYS_MS.length && now >= nextAttemptAt) {
            return reload(reason, now);
        }
    }

    async function safeCheck() {
        try {
            await check();
        } catch (error) {
            // Player being destroyed (channel change): look it up again next time
            cached = null;
        }
    }

    // The timer only exists while the option is enabled
    function setEnabled(enabled) {
        clearInterval(checkTimer);
        checkTimer = null;
        cached = null;
        channel = null;
        if (enabled) {
            lastCheckAt = Date.now();
            checkTimer = setInterval(safeCheck, CHECK_INTERVAL_MS);
        }
    }

    window.addEventListener('message', (event) => {
        if (event.source === window && event.data?.type === 'TNA_PLAYER_REPAIR_SETTING') {
            setEnabled(event.data.enabled);
        }
    });

    // Request initial setting on load
    window.postMessage({ type: 'TNA_GET_PLAYER_REPAIR_SETTING' }, '*');

})();
