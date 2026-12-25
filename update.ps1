# Script de mise à jour automatique pour TwitchNoAds
$ErrorActionPreference = "Stop"

$RemoteUrl = "https://raw.githubusercontent.com/pixeltris/TwitchAdSolutions/master/video-swap-new/video-swap-new-ublock-origin.js"
$DestPath = Join-Path $PSScriptRoot "src\scripts\video-swap.js"

Write-Host "Téléchargement de la dernière version du script de contournement..." -ForegroundColor Cyan

try {
    $Content = [string](Invoke-RestMethod -Uri $RemoteUrl -UseBasicParsing)

    # Validation basique pour s'assurer qu'il contient la variable de version
    if ($Content -notmatch "ourTwitchAdSolutionsVersion") {
        throw "le fichier téléchargé ne semble pas valide (version introuvable)."
    }

    # Le badge et l'optimisation de TwitchNoAds sont repris du fichier actuel, entre ses deux repères
    $Current = [System.IO.File]::ReadAllText($DestPath)
    $Patch = [regex]::Match($Current, '(?s)[ \t]*// TNA-PATCH-START.*?// TNA-PATCH-END')
    if (-not $Patch.Success) {
        throw "repères TNA-PATCH introuvables dans video-swap.js. Retéléchargez l'extension."
    }

    # Ils remplacent les deux mêmes fonctions du script téléchargé
    $Original = [regex]::Match($Content, '(?s)[ \t]*function updateAdblockBanner\(data\).*?function monitorLiveStatus\(\).*?\n    \}(?=\r?\n)')
    if (-not $Original.Success) {
        throw "le script en ligne a trop changé pour garder les modifications de TwitchNoAds."
    }

    # Assemblage sans -replace, qui interpréterait les $ du patch
    $Content = $Content.Substring(0, $Original.Index) + $Patch.Value + $Content.Substring($Original.Index + $Original.Length)
    # En-tête spécifique à uBlock Origin
    $Content = $Content -replace "^twitch-videoad\.js[^\n]*\n", ""
    $Content = $Content -replace "\r?\n", "`r`n"

    [System.IO.File]::WriteAllText($DestPath, $Content, (New-Object System.Text.UTF8Encoding $false))

    Write-Host "Mise à jour réussie !" -ForegroundColor Green
    Write-Host "Veuillez rafraîchir l'extension dans chrome://extensions pour appliquer les changements." -ForegroundColor Yellow
}
catch {
    Write-Host "Erreur, rien n'a été modifié : $_" -ForegroundColor Red
    exit 1
}
