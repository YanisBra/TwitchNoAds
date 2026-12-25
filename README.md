# 🚀 TwitchNoAds

Chrome extension in **Manifest V3** designed to bypass and block 100% of ads on Twitch without altering the user experience, using the Web Worker interception method (`video-swap-new`).

---

## 🎯 Features
* **Ultra-Reliable Ad Blocking:** Uses the `video-swap-new` method to intercept Twitch Web Workers at the very beginning of page loading (`document_start`), guaranteeing 100% blocking without purple screens. Features a persistent, native-style status badge ("Bypassing ad") on the player during the ad bypass.
* **Quick Rewind & Live Buttons:**
  * Perfectly integrated into the Twitch video player, naturally positioned between the Play/Pause button and the Volume control.
  * **Customizable Rewind Duration:** Easily adjust the rewind duration from **10s to 30s** (in 5s increments) directly from the player: hover the rewind button and pick a value, or scroll the mouse wheel over it. Also available as a slider in the extension popup, always in sync.
  * **Go Live:** Instantly catch up to the live stream with a single click.
  * **Smooth Catch-up:** When you are behind, hover the Go Live button and move the slider to play faster (1.1x to 2x) until you are back at the live edge, without skipping anything. Moving it back to 1x, seeking or pausing stops it.
  * **Twitch-native design:** Transparent buttons (no borders), translucent grey hover circles, tactile click feedback, and Twitch-style tooltips ("Rewind Xs", "Go live").
* **Automatic Channel Points Claimer:**
  * Automatically claims channel points as soon as they appear in the chat.
  * Multi-language support, compatible with French and English Twitch chats.
  * Configurable via an on/off toggle directly from the extension popup.
* **CPU, GPU & Data Saver (Background Saver):**
  * Automatically lowers the video quality to `160p` (or equivalent) and hides the chat when the Twitch tab is hidden for more than 10 seconds.
  * Instantly restores the original quality (or auto mode) and displays the chat as soon as the tab comes back to the foreground.
  * **Significant Performance Savings:** Hiding the chat completely stops layout/paint and emoticon rendering calculations. Switching to 160p reduces video decoding overhead and bandwidth usage.
  * Full control via an on/off toggle in the popup.
* **Sidebar Streamer Pins:**
  * Pin your favorite channels to the top of the sidebar.
  * Drag and drop to reorder pinned streamers.
  * Configurable via an on/off toggle in the popup (**disabled by default**).
* **Live Latency in Chat:**
  * Shows how far behind the broadcaster you are, right in the chat input, updated every second.
  * Read directly from the player, without opening Twitch's "Video Stats" overlay.
  * Configurable via an on/off toggle in the popup (**enabled by default**).
* **Automatic Player Repair:**
  * Reloads the live player by itself when it shows an error or stays frozen for 10 seconds, then resumes at the live edge.
  * Ignores pauses and rewinds, and gives ad bypassing more time before stepping in.
  * Configurable via an on/off toggle in the popup (**enabled by default**).
* **Ad Time Saved:** The popup shows how much ad time you skipped, based on the ad durations declared by Twitch.
* **Settings in the Twitch Top Bar:** An icon next to your avatar opens the extension settings directly on the page.
* **English and French:** The popup and everything shown on Twitch follow your browser language: French if it is set to French, English otherwise.
* **Update Checker:** Each time it opens, the popup checks GitHub for a newer release of the extension, and for a newer version of the bypass script.
* **Easy Extension Update:** `update-extension` installs the latest release in place, then a button in the popup reloads the extension.
* **Bypass Script Update:** Dedicated scripts (PowerShell `update.ps1` for Windows and Bash `update.sh` for macOS/Linux) let you instantly update the bypass script.

---

## ⚙️ Installation (Under 60 seconds)

1. **Download** the project by cloning the repository or downloading the ZIP.
2. **Extract** the archive into a folder on your computer (if downloaded as a ZIP).
3. Open **Google Chrome** (or any Chromium-based browser) and go to `chrome://extensions/`.
4. Enable **Developer mode** (toggle in the top right corner).
5. Click the **Load unpacked** button.
6. Select the project folder (the one containing the `manifest.json` file).
7. **Pin** the **TwitchNoAds** icon to your toolbar for easy access!

---

## ⬆️ How to update the extension?

When a new release is out, the popup shows a "New version available!" card.

1. In the extension folder:
   * **On Windows:** double-click `update-extension.cmd`. If Windows shows a warning, choose to run it anyway.
   * **On macOS and Linux:** run `bash update-extension.sh` in a terminal.
2. Open the popup and click **Reload the extension**.
3. Refresh your open Twitch tabs.

Your settings are kept. If you cloned the repository, the script runs `git pull` instead, and stops without changing anything if you have uncommitted changes or are not on `main`.

*Version 2.7.1 and older do not include this script: download the new ZIP one last time and extract it over your current folder.*

---

## 🔄 How to update the bypass script?

Between two releases, only the ad bypass script may need an update.

The extension automatically checks if an update is available when you open the popup. If the script is outdated, a purple indicator will appear prompting you to run the update.

To perform the update:

* **On Windows (PowerShell):**
  1. Open a terminal in the extension folder.
  2. Run the following command:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\update.ps1
     ```
     *(You can copy this command with one click directly from the extension popup)*

* **On macOS and Linux (Bash):**
  1. Open a terminal in the extension folder.
  2. Make the script executable (first time only):
     ```bash
     chmod +x update.sh
     ```
  3. Run the script:
     ```bash
     ./update.sh
     ```

3. Go to `chrome://extensions` and click the **Refresh** icon (circular arrow) on the **TwitchNoAds** extension card to apply the changes.

---

# 🚀 TwitchNoAds (Version Française)

Extension Chrome en **Manifest V3** conçue pour contourner et bloquer 100 % des publicités sur Twitch sans altérer l'expérience utilisateur, en utilisant la méthode d'interception de Web Worker (`video-swap-new`).

---

## 🎯 Fonctionnalités
* **Blocage de publicités ultra-fiable :** Utilise la méthode `video-swap-new` pour intercepter les Web Workers Twitch au tout début du chargement de la page (`document_start`), garantissant 100 % de blocage sans écran violet. Intègre un badge d'état natif ("Contournement de pub") qui reste affiché sur le lecteur pendant toute la durée du contournement.
* **Boutons de Retour Rapide & Direct (Live) :**
  * Parfaitement intégrés au lecteur vidéo Twitch, positionnés de façon naturelle entre le bouton Play/Pause et le contrôle de Volume.
  * **Durée de retour arrière personnalisable :** Ajustez facilement la durée de retour en arrière de **10s à 30s** (par paliers de 5s) directement dans le lecteur : survolez le bouton de retour et choisissez une valeur, ou utilisez la molette dessus. Également disponible via le curseur du popup, toujours synchronisé.
  * **Retour au direct :** Revenez instantanément au live d'un seul clic.
  * **Rattrapage en douceur :** En cas de retard, survolez le bouton de retour au direct et glissez le curseur pour lire en accéléré (de x1,1 à x2) jusqu'au direct, sans rien sauter. Remettre le curseur sur x1, se déplacer dans la vidéo ou mettre en pause l'arrête.
  * **Fidélité visuelle Twitch :** Boutons transparents (sans bordures), survol circulaire gris de style Twitch, retours tactiles au clic, et info-bulles de style Twitch ("Reculer de Xs", "Retour au direct").
* **Collecte automatique des Points de Chaîne :**
  * Clique automatiquement sur les coffres de points bonus du chat dès qu'ils apparaissent.
  * Multi-langues et compatible avec les différents sélecteurs de Twitch (Français, Anglais).
  * Contrôle complet via un bouton marche/arrêt dans la popup.
* **Économiseur de CPU, GPU & Données (Background Saver) :**
  * Abaisse automatiquement la qualité vidéo à `160p` (ou équivalent) et masque le chat Twitch lorsque l'onglet Twitch est masqué pendant plus de 10 secondes.
  * Restaure instantanément la qualité d'origine (ou mode auto) et réaffiche le chat dès que l'onglet revient au premier plan.
  * **Économie CPU & GPU drastique :** Le masquage du chat stoppe complètement les calculs de rendu (layout/paint) et d'émoticônes du chat Twitch. Le passage à 160p réduit à la fois le décodage vidéo et la bande passante (4G/5G).
  * Contrôle complet via un bouton marche/arrêt dans la popup.
* **Épingler des streamers (Sidebar Pins) :**
  * Épinglez vos chaînes favorites en haut de la barre latérale.
  * Glissez-déposez pour réordonner les streamers épinglés.
  * Configurable via un interrupteur dans le popup (**désactivé par défaut**).
* **Latence du live dans le chat :**
  * Affiche votre retard sur le streamer directement dans le champ du chat, actualisé chaque seconde.
  * Lue directement dans le lecteur, sans ouvrir les « Statistiques de la vidéo » de Twitch.
  * Configurable via un interrupteur dans le popup (**activé par défaut**).
* **Réparation automatique du lecteur :**
  * Recharge le live tout seul en cas d'erreur ou d'image figée depuis 10 secondes, puis revient au direct.
  * Ignore les pauses et les retours en arrière, et laisse plus de temps au contournement des pubs avant d'intervenir.
  * Configurable via un interrupteur dans le popup (**activé par défaut**).
* **Temps de pub évité :** La popup affiche le temps de pub que vous n'avez pas subi, d'après la durée des pubs déclarée par Twitch.
* **Réglages dans la barre du haut de Twitch :** Une icône près de votre avatar ouvre les réglages de l'extension directement sur la page.
* **Français et anglais :** La popup et tout ce qui s'affiche sur Twitch suivent la langue de votre navigateur : français s'il est en français, anglais sinon.
* **Vérification des mises à jour :** À chaque ouverture, la popup vérifie sur GitHub s'il existe une release plus récente de l'extension, ainsi qu'une nouvelle version du script de contournement.
* **Mise à jour facile de l'extension :** `update-extension` installe la dernière release sur place, puis un bouton dans la popup recharge l'extension.
* **Mise à jour du script de contournement :** Des scripts dédiés (PowerShell `update.ps1` pour Windows et Bash `update.sh` pour macOS/Linux) permettent de mettre à jour instantanément le code de contournement.

---

## ⚙️ Installation (en moins de 60 secondes)

1. **Téléchargez** le projet en clonant le dépôt ou en téléchargeant le ZIP.
2. **Extrayez** l'archive dans un dossier sur votre ordinateur (si téléchargé en ZIP).
3. Ouvrez **Google Chrome** (ou tout navigateur Chromium) et rendez-vous sur `chrome://extensions/`.
4. Activez le **Mode développeur** (interrupteur en haut à droite).
5. Cliquez sur le bouton **Charger l'extension non empaquetée** (Load unpacked).
6. Sélectionnez le dossier du projet (celui qui contient le fichier `manifest.json`).
7. **Épinglez** l'icône de **TwitchNoAds** à votre barre d'outils pour un accès facile !

---

## ⬆️ Comment mettre à jour l'extension ?

Quand une nouvelle release sort, la popup affiche une carte « Nouvelle version disponible ! ».

1. Dans le dossier de l'extension :
   * **Sur Windows :** double-cliquez sur `update-extension.cmd`. Si Windows affiche un avertissement, choisissez de l'exécuter quand même.
   * **Sur macOS et Linux :** lancez `bash update-extension.sh` dans un terminal.
2. Ouvrez la popup et cliquez sur **Recharger l'extension**.
3. Actualisez vos onglets Twitch ouverts.

Vos réglages sont conservés. Si vous avez cloné le dépôt, le script fait un `git pull` à la place, et s'arrête sans rien changer si vous avez des modifications non commitées ou n'êtes pas sur `main`.

*La version 2.7.1 et les précédentes n'ont pas ce script : téléchargez une dernière fois le nouveau ZIP et extrayez-le par-dessus votre dossier actuel.*

---

## 🔄 Comment mettre à jour le script de contournement ?

Entre deux releases, seul le script de contournement peut avoir besoin d'une mise à jour.

L'extension vérifie automatiquement si une mise à jour est disponible lors de l'ouverture du popup. Si le script n'est plus à jour, un indicateur violet s'affiche et vous invite à lancer la mise à jour.

Pour effectuer la mise à jour :

* **Sur Windows (PowerShell) :**
  1. Ouvrez un terminal dans le dossier de l'extension.
  2. Exécutez la commande suivante :
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\update.ps1
     ```
     *(Vous pouvez copier cette commande en un clic directement depuis le popup de l'extension)*

* **Sur macOS et Linux (Bash) :**
  1. Ouvrez un terminal dans le dossier de l'extension.
  2. Rendez le script exécutable (la première fois) :
     ```bash
     chmod +x update.sh
     ```
  3. Exécutez le script :
     ```bash
     ./update.sh
     ```

3. Allez dans `chrome://extensions` et cliquez sur l'icône **Actualiser** (flèche circulaire) sur la carte de l'extension **TwitchNoAds** pour appliquer les changements.
