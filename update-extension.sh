#!/bin/bash
# Installe la dernière release de TwitchNoAds dans ce dossier (extension entière).
# À ne pas confondre avec update.sh, qui ne met à jour que le script de contournement.

set -e
cd "$(dirname "$0")"

RELEASE_URL="https://api.github.com/repos/YanisBra/TwitchNoAds/releases/latest"
COPYING=false

# say <français> <anglais>
say() {
    case "${LC_ALL:-${LC_MESSAGES:-$LANG}}" in
        fr*) echo "$1" ;;
        *) echo "$2" ;;
    esac
}

fail() {
    if $COPYING; then
        say "Copie interrompue, relancez la mise à jour : $1" "Copy interrupted, run the update again: $2"
    else
        say "Erreur, rien n'a été modifié : $1" "Error, nothing was changed: $2"
    fi
    exit 1
}

manifest_version() {
    sed -n 's/.*"version": *"\([0-9.]*\)".*/\1/p' "$1/manifest.json" | head -n 1
}

# Vrai si $1 est plus récente que $2, nombre par nombre (2.10 > 2.9)
is_newer() {
    awk -v a="$1" -v b="$2" 'BEGIN {
        n = split(a, x, "."); m = split(b, y, ".")
        for (i = 1; i <= (n > m ? n : m); i++) if (x[i] + 0 != y[i] + 0) exit !(x[i] + 0 > y[i] + 0)
        exit 1
    }'
}

main() {
    local installed latest json url tmp
    installed=$(manifest_version .)
    [ -n "$installed" ] || fail "manifest.json illisible." "cannot read manifest.json."

    if [ -e .git ]; then
        # Dépôt cloné : git met à jour, et seulement s'il n'y a rien à écraser
        [ "$(git branch --show-current)" = "main" ] || fail "ce dépôt n'est pas sur la branche main." "this repository is not on the main branch."
        [ -z "$(git status --porcelain --untracked-files=no)" ] || fail "ce dépôt contient des modifications non commitées." "this repository has uncommitted changes."
        git pull --ff-only origin main || fail "git pull a échoué." "git pull failed."
        latest=$(manifest_version .)
    else
        command -v curl >/dev/null 2>&1 || fail "curl doit être installé." "curl must be installed."
        command -v unzip >/dev/null 2>&1 || fail "unzip doit être installé." "unzip must be installed."

        say "Recherche de la dernière version..." "Looking for the latest version..."
        json=$(curl -fsSL "$RELEASE_URL") || fail "GitHub ne répond pas." "GitHub is not responding."
        latest=$(echo "$json" | grep -o '"tag_name": *"[^"]*"' | head -n 1 | sed 's/.*"v\{0,1\}\([0-9.]*\)"$/\1/')
        [ -n "$latest" ] || fail "version de la release introuvable." "release version not found."

        if is_newer "$latest" "$installed"; then
            url=$(echo "$json" | grep -o '"browser_download_url": *"[^"]*/TwitchNoAds-[^"/]*\.zip"' | head -n 1 | sed 's/.*"\(https[^"]*\)"$/\1/')
            [ -n "$url" ] || fail "la release ne contient pas de zip." "the release has no zip."

            say "Téléchargement de la v$latest..." "Downloading v$latest..."
            tmp=$(mktemp -d)
            trap "rm -rf '$tmp'" EXIT
            curl -fsSL "$url" -o "$tmp/release.zip" || fail "téléchargement impossible." "download failed."
            unzip -q "$tmp/release.zip" -d "$tmp/files" || fail "zip illisible." "cannot read the zip."
            [ "$(manifest_version "$tmp/files")" = "$latest" ] || fail "le zip ne correspond pas à la v$latest." "the zip does not match v$latest."

            # manifest.json en dernier : la popup propose de recharger dès qu'il change
            COPYING=true
            mv "$tmp/files/manifest.json" "$tmp/manifest.json"
            cp -R "$tmp/files/." . || fail "copie impossible." "cannot copy the files."
            cp "$tmp/manifest.json" manifest.json || fail "copie impossible." "cannot copy the files."
            COPYING=false
        fi
    fi

    if is_newer "$latest" "$installed"; then
        say "TwitchNoAds est passée de la v$installed à la v$latest !" "TwitchNoAds went from v$installed to v$latest!"
        say "Ouvrez la popup de l'extension et cliquez sur « Recharger l'extension »." "Open the extension popup and click \"Reload the extension\"."
    else
        say "TwitchNoAds est déjà à jour (v$installed)." "TwitchNoAds is already up to date (v$installed)."
    fi
}

# Une seule ligne : ce fichier peut être remplacé pendant la mise à jour
main; exit
