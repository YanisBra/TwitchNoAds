# Installe la dernière release de TwitchNoAds dans ce dossier (extension entière).
# À ne pas confondre avec update.ps1, qui ne met à jour que le script de contournement.
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$ReleaseUrl = "https://api.github.com/repos/YanisBra/TwitchNoAds/releases/latest"
$French = (Get-UICulture).TwoLetterISOLanguageName -eq "fr"
function Select-Text($Fr, $En) { if ($French) { $Fr } else { $En } }

function Get-ExtensionVersion($Folder) {
    $Json = [System.IO.File]::ReadAllText((Join-Path $Folder "manifest.json"))
    [version](ConvertFrom-Json $Json).version
}

$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("TwitchNoAds-" + [guid]::NewGuid())
$Copying = $false

try {
    $Installed = Get-ExtensionVersion $PSScriptRoot

    if (Test-Path -LiteralPath (Join-Path $PSScriptRoot ".git")) {
        # Dépôt cloné : git met à jour, et seulement s'il n'y a rien à écraser
        $Branch = git -C $PSScriptRoot branch --show-current
        if ($LASTEXITCODE -ne 0) { throw (Select-Text "git ne peut pas lire ce dépôt." "git cannot read this repository.") }
        if ($Branch -ne "main") {
            throw (Select-Text "ce dépôt n'est pas sur la branche main." "this repository is not on the main branch.")
        }
        if (git -C $PSScriptRoot status --porcelain --untracked-files=no) {
            throw (Select-Text "ce dépôt contient des modifications non commitées." "this repository has uncommitted changes.")
        }
        git -C $PSScriptRoot pull --ff-only origin main
        if ($LASTEXITCODE -ne 0) { throw (Select-Text "git pull a échoué." "git pull failed.") }
        $Latest = Get-ExtensionVersion $PSScriptRoot
    }
    else {
        Write-Host (Select-Text "Recherche de la dernière version..." "Looking for the latest version...") -ForegroundColor Cyan
        $Release = Invoke-RestMethod -Uri $ReleaseUrl -UseBasicParsing
        $Latest = [version]($Release.tag_name -replace "^v", "")

        if ($Latest -gt $Installed) {
            $Asset = $Release.assets | Where-Object { $_.name -like "TwitchNoAds-*.zip" } | Select-Object -First 1
            if (-not $Asset) { throw (Select-Text "la release ne contient pas de zip." "the release has no zip.") }

            Write-Host (Select-Text "Téléchargement de la v$Latest..." "Downloading v$Latest...") -ForegroundColor Cyan
            $NewFiles = Join-Path $TempDir "files"
            New-Item -ItemType Directory -Path $NewFiles | Out-Null
            $Zip = Join-Path $TempDir "release.zip"
            Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $Zip -UseBasicParsing
            Expand-Archive -LiteralPath $Zip -DestinationPath $NewFiles

            if ((Get-ExtensionVersion $NewFiles) -ne $Latest) {
                throw (Select-Text "le zip ne correspond pas à la v$Latest." "the zip does not match v$Latest.")
            }

            # manifest.json en dernier : la popup propose de recharger dès qu'il change
            $Copying = $true
            Get-ChildItem -LiteralPath $NewFiles -Force | Where-Object { $_.Name -ne "manifest.json" } |
                Copy-Item -Destination $PSScriptRoot -Recurse -Force
            Copy-Item -LiteralPath (Join-Path $NewFiles "manifest.json") -Destination $PSScriptRoot -Force
            $Copying = $false
        }
    }

    if ($Latest -gt $Installed) {
        Write-Host (Select-Text "TwitchNoAds est passée de la v$Installed à la v$Latest !" "TwitchNoAds went from v$Installed to v$Latest!") -ForegroundColor Green
        Write-Host (Select-Text "Ouvrez la popup de l'extension et cliquez sur « Recharger l'extension »." "Open the extension popup and click `"Reload the extension`".") -ForegroundColor Yellow
    }
    else {
        Write-Host (Select-Text "TwitchNoAds est déjà à jour (v$Installed)." "TwitchNoAds is already up to date (v$Installed).") -ForegroundColor Green
    }
}
catch {
    if ($Copying) {
        Write-Host (Select-Text "Copie interrompue, relancez la mise à jour : $_" "Copy interrupted, run the update again: $_") -ForegroundColor Red
    }
    else {
        Write-Host (Select-Text "Erreur, rien n'a été modifié : $_" "Error, nothing was changed: $_") -ForegroundColor Red
    }
    exit 1
}
finally {
    if (Test-Path -LiteralPath $TempDir) { Remove-Item -LiteralPath $TempDir -Recurse -Force }
}
