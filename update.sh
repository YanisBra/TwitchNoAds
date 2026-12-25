#!/bin/bash
# Script de mise à jour automatique pour TwitchNoAds

set -e
cd "$(dirname "$0")"

REMOTE_URL="https://raw.githubusercontent.com/pixeltris/TwitchAdSolutions/master/video-swap-new/video-swap-new-ublock-origin.js"
DEST_PATH="src/scripts/video-swap.js"

fail() {
    echo -e "\033[31mErreur, rien n'a été modifié : $1\033[0m"
    exit 1
}

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

echo -e "\033[36mTéléchargement de la dernière version du script de contournement...\033[0m"

if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$REMOTE_URL" -o "$TMP_DIR/remote.js" || fail "téléchargement impossible."
elif command -v wget >/dev/null 2>&1; then
    wget -qO "$TMP_DIR/remote.js" "$REMOTE_URL" || fail "téléchargement impossible."
else
    fail "curl ou wget doit être installé pour télécharger le script."
fi

# Validation basique pour s'assurer qu'il contient la variable de version
grep -q "ourTwitchAdSolutionsVersion" "$TMP_DIR/remote.js" || fail "le fichier téléchargé ne semble pas valide (version introuvable)."

# Le badge et l'optimisation de TwitchNoAds sont repris du fichier actuel, entre ses deux repères
awk '
    { sub(/\r$/, "") }
    /\/\/ TNA-PATCH-START/ { inside = 1 }
    inside { print }
    /\/\/ TNA-PATCH-END/ { if (inside) found = 1; inside = 0 }
    END { exit !found }
' "$DEST_PATH" > "$TMP_DIR/patch.js" || fail "repères TNA-PATCH introuvables dans video-swap.js. Retéléchargez l'extension."

# Ils remplacent les deux mêmes fonctions du script téléchargé
awk -v patch="$TMP_DIR/patch.js" '
    { sub(/\r$/, "") }
    # En-tête spécifique à uBlock Origin
    NR == 1 && /^twitch-videoad\.js/ { next }
    !done && /^[ \t]*function updateAdblockBanner\(data\)/ {
        while ((getline line < patch) > 0) print line
        skip = 1
    }
    skip && /function monitorLiveStatus\(\)/ { last = 1 }
    skip { if (last && /^    }$/) { skip = 0; done = 1 }; next }
    { print }
    END { exit !done }
' "$TMP_DIR/remote.js" > "$TMP_DIR/new.js" || fail "le script en ligne a trop changé pour garder les modifications de TwitchNoAds."

cat "$TMP_DIR/new.js" > "$DEST_PATH"

echo -e "\033[32mMise à jour réussie !\033[0m"
echo -e "\033[33mVeuillez rafraîchir l'extension dans chrome://extensions pour appliquer les changements.\033[0m"
