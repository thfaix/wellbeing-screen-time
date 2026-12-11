#!/bin/sh
# Link src/ into the GNOME extensions folder and enable the extension.
set -eu
uuid=wellbeing-screen-time@tfaix
dir="$HOME/.local/share/gnome-shell/extensions"
mkdir -p "$dir"
ln -sfn "$(cd "$(dirname "$0")" && pwd)/src" "$dir/$uuid"
glib-compile-schemas "$(cd "$(dirname "$0")" && pwd)/src/schemas"
gnome-extensions enable "$uuid" 2>/dev/null || true
echo "Installed $uuid. On Wayland, log out and back in to load it."
