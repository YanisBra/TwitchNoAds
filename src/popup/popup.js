/* ── Langue du navigateur : _locales/fr en français, _locales/en pour les autres ── */
// Fichiers mis à jour mais extension pas encore rechargée : Chrome ne trouve pas les
// traductions, on garde alors le texte anglais
const t = (key, fallback) => chrome.i18n.getMessage(key) || fallback;
const LANG = t('lang', 'en');

document.documentElement.lang = LANG;
document.querySelectorAll('[data-i18n]').forEach((el) => {
  el.textContent = t(el.dataset.i18n, el.textContent);
});

const LOCAL_SCRIPT_URL = chrome.runtime.getURL('src/scripts/video-swap.js');
const REMOTE_SCRIPT_URL = 'https://raw.githubusercontent.com/pixeltris/TwitchAdSolutions/master/video-swap-new/video-swap-new.user.js';
const LATEST_RELEASE_URL = 'https://api.github.com/repos/YanisBra/TwitchNoAds/releases/latest';
const VERSION_REGEX = /const\s+ourTwitchAdSolutionsVersion\s*=\s*(\d+);/;

const adTimeEl    = document.getElementById('adTimeSaved');
const resetBtn    = document.getElementById('resetBtn');
const statusBadge = document.getElementById('statusBadge');
const statusDot   = document.getElementById('statusDot');
const statusText  = document.getElementById('statusText');
const versionEl   = document.getElementById('versionText');

/* ── Version (mise à jour via checkUpdates) ── */

/* ── Affiche le temps de pub évité : « 45 s », « 3 min 12 s », « 1 h 24 min » ── */
function renderAdTime(totalSeconds) {
  if (!adTimeEl) return;
  const total = Math.round(totalSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;

  let parts = [[seconds, 's']];
  if (hours > 0) parts = [[hours, 'h'], [minutes, 'min']];
  else if (minutes > 0) parts = [[minutes, 'min'], [seconds, 's']];

  adTimeEl.replaceChildren(...parts.flatMap(([value, unit]) => {
    const unitEl = document.createElement('span');
    unitEl.className = 'stat-unit';
    unitEl.textContent = ` ${unit} `;
    return [value.toLocaleString(LANG), unitEl];
  }));
}

/* ── Lecture depuis le storage ── */
chrome.storage.local.get(['adSecondsSaved'], (data) => {
  renderAdTime(data.adSecondsSaved ?? 0);
});

/* ── Reset ── */
if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    chrome.storage.local.set({ adSecondsSaved: 0 }, () => {
      renderAdTime(0);
    });
  });
}

/* ── Storage listener for live updates ── */
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.adSecondsSaved) {
        renderAdTime(changes.adSecondsSaved.newValue || 0);
    }
});

/* ── Update checker ── */
// Compare deux versions « 2.6.5 » / « v2.7 » nombre par nombre (2.10 > 2.9)
function isNewerVersion(candidate, current) {
    const parse = (v) => v.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const a = parse(candidate);
    const b = parse(current);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return diff > 0;
    }
    return false;
}

// Dernière release de l'extension (brouillons et préversions exclus par GitHub)
async function fetchLatestRelease() {
    const res = await fetch(LATEST_RELEASE_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`GitHub : ${res.status}`);
    const release = await res.json();
    if (!release.tag_name) throw new Error('Release sans version');
    return { version: release.tag_name.replace(/^v/i, ''), url: release.html_url };
}

// Version des fichiers sur le disque : Chrome les relit à chaque fois, alors que getManifest()
// garde la version chargée. Elles diffèrent après update-extension, jusqu'au rechargement
async function fetchDiskVersion() {
    const res = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
    return (await res.json()).version;
}

// Affiche la carte « Recharger » si une version plus récente attend sur le disque
async function showReloadIfReady() {
    const installed = chrome.runtime.getManifest().version;
    const onDisk = await fetchDiskVersion().catch(() => installed);
    if (!isNewerVersion(onDisk, installed)) return false;

    showUpdateStatus(t('statusReloadRequired', 'Reload required'));
    document.getElementById('reload-local-ver').textContent = installed;
    document.getElementById('reload-new-ver').textContent = onDisk;
    document.getElementById('releaseCard').style.display = 'none';
    document.getElementById('reloadCard').style.display = 'block';
    return true;
}

// Script de contournement : version locale et version en ligne
async function fetchScriptVersions() {
    const localText = await (await fetch(LOCAL_SCRIPT_URL)).text();
    const localMatch = localText.match(VERSION_REGEX);
    const local = localMatch ? parseInt(localMatch[1], 10) : 0;

    if (versionEl && local > 0) {
        versionEl.textContent = `v${local}`;
    }

    const remoteRes = await fetch(REMOTE_SCRIPT_URL + '?t=' + Date.now());
    if (!remoteRes.ok) throw new Error(`Script distant : ${remoteRes.status}`);
    const remoteMatch = (await remoteRes.text()).match(VERSION_REGEX);
    return { local, remote: remoteMatch ? parseInt(remoteMatch[1], 10) : 0 };
}

function showUpdateStatus(text) {
    if (statusBadge) {
        statusBadge.style.background = 'rgba(255, 71, 71, 0.1)';
        statusBadge.style.color = '#ff4747';
        statusBadge.style.borderColor = 'rgba(255, 71, 71, 0.2)';
    }
    if (statusDot) {
        statusDot.style.backgroundColor = '#ff4747';
        statusDot.style.boxShadow = '0 0 8px #ff4747';
    }
    if (statusText) statusText.textContent = text;
}

async function checkUpdates() {
    if (await showReloadIfReady()) return;

    const [release, script] = await Promise.allSettled([fetchLatestRelease(), fetchScriptVersions()]);
    const installed = chrome.runtime.getManifest().version;

    // Une nouvelle release passe avant tout : elle contient aussi le script
    if (release.status === 'fulfilled' && isNewerVersion(release.value.version, installed)) {
        showUpdateStatus(t('statusUpdateAvailable', 'Update available'));
        document.getElementById('release-local-ver').textContent = installed;
        document.getElementById('release-remote-ver').textContent = release.value.version;
        document.getElementById('release-link').href = release.value.url;
        document.getElementById('releaseCard').style.display = 'block';

        // Popup restée ouverte pendant la mise à jour : le bouton apparaît tout seul
        const timer = setInterval(async () => {
            if (await showReloadIfReady()) clearInterval(timer);
        }, 2000);
    } else if (script.status === 'fulfilled' && script.value.remote > script.value.local) {
        showUpdateStatus(t('statusUpdateRequired', 'Update required'));
        document.getElementById('local-ver').textContent = script.value.local;
        document.getElementById('remote-ver').textContent = script.value.remote;
        document.getElementById('updateCard').style.display = 'block';
    } else if (release.status === 'fulfilled' && script.status === 'fulfilled') {
        if (statusText) statusText.textContent = t('statusUpToDate', 'Active and up to date');
    } else {
        // Sans réponse des deux sources, on n'affirme pas que tout est à jour
        if (statusBadge) statusBadge.classList.add('inactive');
        if (statusText) statusText.textContent = t('statusCheckFailed', 'Check failed');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    checkUpdates();

    const claimPointsToggle = document.getElementById('claimPointsToggle');
    if (claimPointsToggle) {
        chrome.storage.local.get(['autoClaimPoints'], (data) => {
            // Option is disabled (false) by default
            claimPointsToggle.checked = data.autoClaimPoints ?? false;
        });

        claimPointsToggle.addEventListener('change', () => {
            chrome.storage.local.set({ autoClaimPoints: claimPointsToggle.checked });
        });
    }

    const bgSaverToggle = document.getElementById('bgSaverToggle');
    if (bgSaverToggle) {
        chrome.storage.local.get(['autoBackgroundSaver'], (data) => {
            // Option is disabled (false) by default
            bgSaverToggle.checked = data.autoBackgroundSaver ?? false;
        });

        bgSaverToggle.addEventListener('change', () => {
            chrome.storage.local.set({ autoBackgroundSaver: bgSaverToggle.checked });
        });
    }

    const sidebarPinsToggle = document.getElementById('sidebarPinsToggle');
    if (sidebarPinsToggle) {
        chrome.storage.local.get(['enableSidebarPins'], (data) => {
            // Option is disabled (false) by default
            sidebarPinsToggle.checked = data.enableSidebarPins ?? false;
        });

        sidebarPinsToggle.addEventListener('change', () => {
            chrome.storage.local.set({ enableSidebarPins: sidebarPinsToggle.checked });
        });
    }

    const latencyToggle = document.getElementById('latencyToggle');
    if (latencyToggle) {
        chrome.storage.local.get(['showLatency'], (data) => {
            // Option is enabled (true) by default
            latencyToggle.checked = data.showLatency ?? true;
        });

        latencyToggle.addEventListener('change', () => {
            chrome.storage.local.set({ showLatency: latencyToggle.checked });
        });
    }

    const playerRepairToggle = document.getElementById('playerRepairToggle');
    if (playerRepairToggle) {
        chrome.storage.local.get(['autoRepairPlayer'], (data) => {
            // Option is enabled (true) by default
            playerRepairToggle.checked = data.autoRepairPlayer ?? true;
        });

        playerRepairToggle.addEventListener('change', () => {
            chrome.storage.local.set({ autoRepairPlayer: playerRepairToggle.checked });
        });
    }

    document.getElementById('reloadBtn').addEventListener('click', () => chrome.runtime.reload());

    if (navigator.userAgent.includes('Windows')) {
        document.getElementById('release-how').textContent = t('releaseHowWindows', 'In the extension folder, double-click:');
        document.getElementById('release-cmd').textContent = 'update-extension.cmd';
    }

    const cmdElement = document.getElementById('update-cmd');
    if (cmdElement) {
        // Détecter l'OS pour afficher la bonne commande
        const isWindows = navigator.userAgent.toLowerCase().includes('win');
        cmdElement.textContent = isWindows ? '.\\update.ps1' : './update.sh';

        cmdElement.addEventListener('click', () => {
            navigator.clipboard.writeText(cmdElement.textContent).then(() => {
                const originalText = cmdElement.textContent;
                cmdElement.textContent = t('copied', 'Copied!');
                cmdElement.style.color = "var(--green, #22c55e)";
                setTimeout(() => {
                    cmdElement.textContent = originalText;
                    cmdElement.style.color = "#ff47ff";
                }, 1500);
            });
        });
    }

    const rewindSlider = document.getElementById('rewindSlider');
    const rewindVal = document.getElementById('rewindVal');
    if (rewindSlider && rewindVal) {
        chrome.storage.local.get(['rewindDuration'], (data) => {
            const val = data.rewindDuration ?? 30;
            rewindSlider.value = val;
            rewindVal.textContent = val + 's';
        });

        rewindSlider.addEventListener('input', () => {
            const val = parseInt(rewindSlider.value, 10);
            rewindVal.textContent = val + 's';
            chrome.storage.local.set({ rewindDuration: val });
        });
    }
});

/* ── Ouverte dans la page Twitch (top-nav-settings.js) ── */
if (window.parent !== window) {
    document.documentElement.classList.add('embedded');

    // Le panneau s'adapte à la hauteur du contenu
    new ResizeObserver(() => {
        window.parent.postMessage({ type: 'TNA_POPUP_HEIGHT', height: document.body.offsetHeight }, '*');
    }).observe(document.body);

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') window.parent.postMessage({ type: 'TNA_POPUP_CLOSE' }, '*');
    });
}
