# Wellbeing Screen Time

A GNOME Shell top bar indicator that shows today's screen time, as `8h40m`,
from GNOME's own Wellbeing data. A small ring next to it fills toward your
daily limit and turns orange at 75% and red past it.

The dropdown shows today against the limit (time left or over), the last 7
days with their average, and a link to Settings › Wellbeing.

## Data source

GNOME Shell 48+ records every change of the session's active state in
`~/.local/share/gnome-shell/session-active-history.json` (the same file the
Wellbeing page of Settings reads). Screen time is the sum of the active spans;
the open one counts up to now. The daily limit comes from
`org.gnome.desktop.screen-time-limits daily-limit-seconds`, and is used as a
goal even when the limit itself is off. Nothing leaves your machine.

Screen time history must be on: Settings › Wellbeing › Screen Time.

## Install

```sh
./install.sh
```

It links `src/` into `~/.local/share/gnome-shell/extensions/` and enables
the extension. On Wayland, log out and back in to load it.

## Test

```sh
gjs -m tests/test-screenTime.js
```

## Credits

- Panel and popup design after
  [Claude Code Usage Monitor](https://github.com/dvdstelt/ClaudeCodeUsage).
- Reading the Wellbeing session history after
  [Wellbeing Widget](https://github.com/mH-13/wellbeing-widget).

## Limits

After a crash or power loss, GNOME closes the open active span only at the
next boot, so the powered-off time counts as screen time
([gnome-shell#8289](https://gitlab.gnome.org/GNOME/gnome-shell/-/issues/8289)).
This extension does not correct for that; Wellbeing Widget does, using
`journalctl` boot ends.

## License

GPL-2.0-or-later
