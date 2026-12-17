# Wellbeing Screen Time Monitor

<img width="260" alt="Top bar indicator with its dropdown: today against the daily goal and the last 7 days" align="right" src="assets/screenshot-dropdown.png" />

A GNOME Shell top bar indicator that shows today's screen time, as `08h40m`,
from GNOME's own Wellbeing data, with a gauge that fills toward your daily
time: a limit to stay under, or a goal to reach.

## Features

- **Top bar indicator** with an optional Wellbeing icon, a gauge (a circle, a
  bar, or none), and today's time.
- **Limit or goal.** In limit mode the gauge turns orange at 75% of your daily
  time and red past it. In goal mode it goes from red to orange and yellow,
  turns green once the goal is reached, then teal, blue and purple as you go
  further past it, and the dropdown shows the time still to go.
- **Dropdown** with today against the daily time (left or over, or to go in
  goal mode), the last 7 days as bars with their average, a link to
  Settings › Wellbeing, and a cog for the preferences. Like the top bar gauge,
  a day's bar is full once it reaches the daily time.
- **Last 7 days on or off.** Hide the past days to keep the dropdown to today
  only.
- **Business days only.** Leave Saturday and Sunday out of the last 7 days and
  their average.
- **Configurable** icon, gauge, gauge mode, time format (`08h40m` or `08:40`),
  text color (white or grey), bold text and font size.
- **Private.** It reads the history GNOME already keeps on your machine;
  nothing leaves it.

## Requirements

- GNOME Shell 48, 49, 50 or 51 (the versions with the Wellbeing settings).
- Screen time history on: Settings › Wellbeing › Screen Time.

## Install

### From the extensions website

Install it from its page on extensions.gnome.org:
[Wellbeing Screen Time Monitor](https://extensions.gnome.org/extension/12262/wellbeing-screen-time-monitor/).
Turn it on there, or in the Extensions app; the settings schema is compiled for
you on install.

### From source

The extension source lives in `src/`. `install.sh` links that folder into the
GNOME extensions folder, compiles the settings schema and enables the
extension:

```sh
git clone https://github.com/thfaix/wellbeing-screen-time.git
cd wellbeing-screen-time
./install.sh
```

The compiled schema is a gitignored build artifact, so run `./install.sh`
again after a pull that changes the settings; otherwise the extension fails to
start with `GSettings key … not found in schema`.

On Wayland a newly installed extension only loads after you log out and back
in. On X11 you can reload the shell with `Alt+F2`, then `r`, then Enter.

### Uninstall

```sh
gnome-extensions disable wellbeing-screen-time@thfaix.github.io
rm ~/.local/share/gnome-shell/extensions/wellbeing-screen-time@thfaix.github.io
```

## Configuration

Open the preferences from the dropdown (the cog button) or with:

```sh
gnome-extensions prefs wellbeing-screen-time@thfaix.github.io
```

**Top bar**

| Option | Choices | Default |
|---|---|---|
| Wellbeing icon | on / off | off |
| Gauge | circle, bar, none | circle |
| Gauge mode | limit, goal | limit |
| Time spent | on / off | on |
| Time format | `08h40m`, `08:40` | `08h40m` |
| Text color | white, grey | white |
| Bold text | on / off | on |
| Font size | 6–24 pt | 11 pt |

**Dropdown menu**

| Option | Choices | Default |
|---|---|---|
| Last 7 days | on / off | on |
| Business days only | on / off | off |

The daily time is the limit set in Settings › Wellbeing. When the limit itself
is off, the extension still uses its value as a target for the gauge.

| Gauge mode | Colors as today's time grows |
|---|---|
| Limit | green, orange from 75%, red from 100% |
| Goal | red, orange from ⅓, yellow from ⅔, green from 100%, teal from 125%, blue from 150%, purple from 200% |

## Data source

GNOME Shell records every change of the session's active state in
`~/.local/share/gnome-shell/session-active-history.json`, the file the
Wellbeing page of Settings reads. Screen time is the sum of the active spans;
the open one counts up to now. The extension reads the file every 30 seconds
and each time the dropdown opens. The daily limit comes from
`org.gnome.desktop.screen-time-limits daily-limit-seconds`.

### Known limit

After a crash or power loss, GNOME closes the open active span only at the
next boot, so the powered-off time counts as screen time
([gnome-shell#8289](https://gitlab.gnome.org/GNOME/gnome-shell/-/issues/8289)).
This extension does not correct for that;
[Wellbeing Widget](https://github.com/mH-13/wellbeing-widget) does, using
`journalctl` boot ends.

## Development

```sh
gjs -m tests/test-screenTime.js
```

The tests cover the screen time calculation, the time formats and the gauge
colors in both modes; they need no GNOME Shell session.

## Credits

- Panel and popup design after
  [Claude Code Usage Monitor](https://github.com/dvdstelt/ClaudeCodeUsage);
  the `Ring` and `FillLayout` classes are adapted from it (credited in
  `src/extension.js`).
- Reading the Wellbeing session history after
  [Wellbeing Widget](https://github.com/mH-13/wellbeing-widget).

## License

Released under the GNU General Public License, version 2 or later (GPL-2.0-or-later). See `LICENSE` for the full text.

## Disclaimer

This is an unofficial, community project. It is not affiliated with or endorsed by the GNOME Project or the GNOME Foundation. It reads GNOME Shell's internal session history file, whose location and format may change at any time.
