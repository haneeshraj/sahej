#!/bin/bash
# Installs Sahaj for After Effects on macOS, for the current user (no administrator password).
#   Double-click it (the first time: right-click > Open). To remove Sahaj, run it with --uninstall:
#   bash "Install Sahaj.command" --uninstall
cd "$(dirname "$0")" || exit 1
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/dev.sahaj.ae"

finish() {
  echo ""
  read -r -p "Press Return to close this window." _
  exit "$1"
}

if pgrep -xq "After Effects"; then
  echo "Please close After Effects first, then run this again."
  finish 1
fi

if [ "$1" = "--uninstall" ]; then
  if [ -d "$DEST" ]; then
    rm -rf "$DEST"
    echo "Removed Sahaj."
  else
    echo "Sahaj isn't installed."
  fi
  echo "Your Sahaj settings and presets stay in ~/Library/Application Support/Sahaj. Delete that folder to remove them too."
  finish 0
fi

echo "Installing Sahaj for After Effects"
echo "by Haneesh Raj Banisetti. Free and open source (MIT License, see LICENSE.txt)."

# 1. The extension. A .zxp is a signed zip; it is unpacked into your Adobe extensions folder.
ZXP=$(ls -1 Sahaj-*.zxp 2>/dev/null | sort -r | head -n 1)
if [ -z "$ZXP" ]; then
  echo "Couldn't find Sahaj-*.zxp next to this script. Unzip the whole download first."
  finish 1
fi
rm -rf "$DEST"
mkdir -p "$DEST"
if ! ditto -x -k "$ZXP" "$DEST" || [ ! -f "$DEST/CSXS/manifest.xml" ]; then
  echo "The package looks damaged. Download it again."
  finish 1
fi
echo "  Installed ${ZXP%.zxp}"

# 2. Let After Effects load extensions that don't come from Adobe Exchange (CEP 11 and 12).
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
echo "  Allowed After Effects to load it"

echo ""
echo "Done. Open After Effects, then Window > Extensions > Sahaj. Sahaj Mini, the slim bar of favorites, is in the same menu."
finish 0
