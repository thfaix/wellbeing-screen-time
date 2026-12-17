// Run with: gjs -m tests/test-screenTime.js
import {activeSpans, secondsBetween, dayBounds, historyStart, formatDuration, formatTime, level} from '../src/lib/screenTime.js';

let failures = 0;
function eq(actual, expected, name) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a !== e) {
        failures++;
        print(`FAIL ${name}: got ${a}, expected ${e}`);
    } else {
        print(`ok   ${name}`);
    }
}

const on = t => ({oldState: 0, newState: 1, wallTimeSecs: t});
const off = t => ({oldState: 1, newState: 0, wallTimeSecs: t});

eq(formatDuration(8 * 3600 + 40 * 60), '8h40m', 'format 8h40m');
eq(formatDuration(8 * 3600 + 40 * 60 + 59), '8h40m', 'format drops seconds');
eq(formatDuration(5 * 60), '0h05m', 'format pads minutes');
eq(formatDuration(0), '0h00m', 'format zero');
eq(formatDuration(-10), '0h00m', 'format negative');
eq(formatDuration(25 * 3600), '25h00m', 'format past a day');

const t = 8 * 3600 + 40 * 60 + 23;
eq(formatTime(t, 'hm'), '08h40m', 'time hm');
eq(formatTime(t, 'colon-hm'), '08:40', 'time colon-hm');
eq(formatTime(t, 'bogus'), '08h40m', 'time unknown format');
eq(formatTime(65, 'colon-hm'), '00:01', 'time pads hours');
eq(formatTime(26 * 3600, 'colon-hm'), '26:00', 'time past a day');

eq(activeSpans([on(100), off(200), on(300), off(350)], 1000), [[100, 200], [300, 350]], 'closed spans');
eq(activeSpans([on(100), off(200), on(300)], 1000), [[100, 200], [300, 1000]], 'open span ends now');
eq(activeSpans([off(50), on(100), on(150), off(200)], 1000), [[100, 200]], 'stray transitions');
eq(activeSpans([on(100), {newState: 0}, off(200)], 1000), [[100, 200]], 'skips bad entries');
eq(activeSpans(null, 1000), [], 'no history');

eq(secondsBetween([[100, 200], [300, 1000]], 150, 400), 150, 'clips spans to range');
eq(secondsBetween([[100, 200]], 300, 400), 0, 'span outside range');

const now = new Date(2026, 11, 11, 15, 30);
const [todayStart, todayEnd] = dayBounds(now);
eq(todayEnd - todayStart, 86400, 'day is 24h');
eq(new Date(todayStart * 1000).getHours(), 0, 'day starts at local midnight');
eq(dayBounds(now, 1)[1], todayStart, 'yesterday ends at today start');

// Work across midnight counts on both days.
const spans = activeSpans([on(todayStart - 3600), off(todayStart + 1800)], todayStart + 7200);
eq(secondsBetween(spans, ...dayBounds(now, 1)), 3600, 'before midnight on yesterday');
eq(secondsBetween(spans, todayStart, todayEnd), 1800, 'after midnight on today');

eq(historyStart([{foo: 1}, on(42), off(50)]), 42, 'history start');
eq(historyStart([]), null, 'history start empty');

const goal = 9 * 3600;
eq(level(3600, 8 * 3600), 'green', 'limit: green under 75%');
eq(level(6 * 3600, 8 * 3600), 'orange', 'limit: orange from 75%');
eq(level(8 * 3600, 8 * 3600), 'red', 'limit: red at the limit');
eq(level(3600, 8 * 3600, 'limit'), 'green', 'limit: explicit mode');
eq(level(3600, 0), 'green', 'no target');
eq(level(0, goal, 'goal'), 'red', 'goal: red at 0');
eq(level(2 * 3600, goal, 'goal'), 'red', 'goal: red under a third');
eq(level(3 * 3600, goal, 'goal'), 'orange', 'goal: orange from a third');
eq(level(6 * 3600, goal, 'goal'), 'yellow', 'goal: yellow from two thirds');
eq(level(goal - 60, goal, 'goal'), 'yellow', 'goal: yellow just before');
eq(level(goal, goal, 'goal'), 'green', 'goal: green when reached');
eq(level(1.2 * goal, goal, 'goal'), 'green', 'goal: green until 125%');
eq(level(1.25 * goal, goal, 'goal'), 'teal', 'goal: teal from 125%');
eq(level(1.5 * goal, goal, 'goal'), 'blue', 'goal: blue from 150%');
eq(level(2 * goal - 60, goal, 'goal'), 'blue', 'goal: blue just before 200%');
eq(level(2 * goal, goal, 'goal'), 'purple', 'goal: purple from 200%');
eq(level(3 * goal, goal, 'goal'), 'purple', 'goal: purple past 200%');
eq(level(3600, 0, 'goal'), 'green', 'goal: no target');

if (failures) {
    print(`${failures} failed`);
    imports.system.exit(1);
}
print('all passed');
