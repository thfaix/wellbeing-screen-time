// Screen time from GNOME Wellbeing's session history.
//
// No GNOME Shell imports, so it runs under plain `gjs -m` for the tests.
//
// GNOME Shell (48+) records every change of the session's active state in
// ~/.local/share/gnome-shell/session-active-history.json as
// {oldState, newState, wallTimeSecs}, with 1 = active and 0 = idle/locked.
// The Wellbeing page of Settings reads the same file. Screen time is the
// sum of the active spans; the last one is still open while you work.
// Reading this file follows Wellbeing Widget by mH-13
// (https://github.com/mH-13/wellbeing-widget, GPL-2.0-or-later).
//
// SPDX-License-Identifier: GPL-2.0-or-later

export const HISTORY_FILE = ['gnome-shell', 'session-active-history.json'];

// [[start, end], ...] in epoch seconds. An active span still open at the
// end of the history ends at nowSecs.
export function activeSpans(history, nowSecs) {
    const spans = [];
    let start = null;
    for (const entry of Array.isArray(history) ? history : []) {
        const t = entry?.wallTimeSecs;
        if (typeof t !== 'number' || !Number.isFinite(t))
            continue;
        if (entry.newState === 1) {
            start ??= t;
        } else if (start !== null) {
            if (t > start)
                spans.push([start, t]);
            start = null;
        }
    }
    if (start !== null && nowSecs > start)
        spans.push([start, nowSecs]);
    return spans;
}

// Active seconds of spans inside [from, to).
export function secondsBetween(spans, from, to) {
    let total = 0;
    for (const [s, e] of spans)
        total += Math.max(0, Math.min(e, to) - Math.max(s, from));
    return total;
}

// [start, end) of the local day `daysAgo` days before `now`, in epoch
// seconds. Real local midnights, so DST days keep their length.
export function dayBounds(now, daysAgo = 0) {
    const y = now.getFullYear(), m = now.getMonth(), d = now.getDate() - daysAgo;
    return [new Date(y, m, d).getTime() / 1000, new Date(y, m, d + 1).getTime() / 1000];
}

// The first time the history knows about, or null when it is empty.
export function historyStart(history) {
    const first = (Array.isArray(history) ? history : [])
        .find(e => typeof e?.wallTimeSecs === 'number' && Number.isFinite(e.wallTimeSecs));
    return first ? first.wallTimeSecs : null;
}

// 31260 -> '8h41m', 300 -> '0h05m'.
export function formatDuration(secs) {
    const minutes = Math.floor(Math.max(0, secs) / 60);
    return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}m`;
}

// The top bar's time formats (the time-format setting), for 31260 seconds:
// hm '08h41m', colon-hm '08:41'.
export function formatTime(secs, format) {
    const minutes = Math.floor(Math.max(0, secs) / 60);
    const h = String(Math.floor(minutes / 60)).padStart(2, '0');
    const m = String(minutes % 60).padStart(2, '0');
    return format === 'colon-hm' ? `${h}:${m}` : `${h}h${m}m`;
}

// The gauge color for secs against the daily target (the gauge-mode setting).
// limit: green under 75%, orange up to the limit, red past it.
// goal: red under a third, orange under two thirds, yellow until the goal
// is reached, then green, teal from 125%, blue from 150% and purple from 200%.
export function level(secs, targetSecs, mode = 'limit') {
    if (!(targetSecs > 0))
        return 'green';
    const ratio = secs / targetSecs;
    if (mode === 'goal') {
        if (ratio >= 1)
            return ratio >= 2 ? 'purple' : ratio >= 1.5 ? 'blue' : ratio >= 1.25 ? 'teal' : 'green';
        return ratio >= 2 / 3 ? 'yellow' : ratio >= 1 / 3 ? 'orange' : 'red';
    }
    return ratio >= 1 ? 'red' : ratio >= 0.75 ? 'orange' : 'green';
}
