// Wellbeing Screen Time Monitor: today's screen time from GNOME Wellbeing
// in the top bar, as '08h40m' next to a gauge that fills toward the daily
// limit.
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Cairo from 'gi://cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';

import {
    HISTORY_FILE, activeSpans, secondsBetween, dayBounds, historyStart,
    formatDuration, formatTime, level,
} from './lib/screenTime.js';

const REFRESH_SECONDS = 30;
const PAST_DAYS = 7;
const RING_SIZE = 16;
const RING_STROKE = 3;
const COLORS = {
    track: [0.5, 0.5, 0.5, 0.3],
    green: [0x33 / 255, 0xd1 / 255, 0x7a / 255, 1],
    yellow: [0xf6 / 255, 0xd3 / 255, 0x2d / 255, 1],
    orange: [1, 0x78 / 255, 0, 1],
    red: [0xe0 / 255, 0x1b / 255, 0x24 / 255, 1],
    teal: [0x21 / 255, 0x90 / 255, 0xa4 / 255, 1],
    blue: [0x35 / 255, 0x84 / 255, 0xe4 / 255, 1],
    purple: [0x91 / 255, 0x41 / 255, 0xac / 255, 1],
};
const VERTICAL = {orientation: Clutter.Orientation.VERTICAL};
// The text-color setting's choices.
const TEXT_COLORS = {white: '#ffffff', grey: '#9a9996'};

// Today's share of the daily limit as a ring, drawn with Cairo.
// Adapted from the Ring of Claude Code Usage Monitor by dvdstelt
// (https://github.com/dvdstelt/ClaudeCodeUsage, GPL-2.0).
const Ring = GObject.registerClass(
class Ring extends St.DrawingArea {
    _init() {
        super._init({width: RING_SIZE, height: RING_SIZE, y_align: Clutter.ActorAlign.CENTER});
        this._fraction = 0;
        this._level = 'green';
    }

    setValue(fraction, lvl) {
        this._fraction = Math.max(0, Math.min(1, fraction));
        this._level = lvl;
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const radius = Math.min(w, h) / 2 - RING_STROKE / 2;
        cr.setLineWidth(RING_STROKE);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setSourceRGBA(...COLORS.track);
        cr.arc(w / 2, h / 2, radius, 0, 2 * Math.PI);
        cr.stroke();
        if (this._fraction > 0) {
            const start = -Math.PI / 2;
            cr.setSourceRGBA(...COLORS[this._level]);
            cr.arc(w / 2, h / 2, radius, start, start + this._fraction * 2 * Math.PI);
            cr.stroke();
        }
        cr.$dispose();
    }
});

// Gives the track's one child, the fill, a share of the track's width, so
// the width stays in the stylesheet (and follows the display scale).
// Adapted from the FillLayout of Claude Code Usage Monitor by dvdstelt
// (https://github.com/dvdstelt/ClaudeCodeUsage, GPL-2.0).
const FillLayout = GObject.registerClass(
class FillLayout extends Clutter.LayoutManager {
    _init() {
        super._init();
        this._fraction = 0;
    }

    setFraction(fraction) {
        this._fraction = Math.max(0, Math.min(1, fraction));
        this.layout_changed();
    }

    vfunc_get_preferred_width() {
        return [0, 0];
    }

    vfunc_get_preferred_height(container, forWidth) {
        return container.get_first_child()?.get_preferred_height(forWidth) ?? [0, 0];
    }

    vfunc_allocate(container, box) {
        const fill = container.get_first_child();
        if (!fill)
            return;
        const fillBox = box.copy();
        // A fill narrower than it is tall cannot be rounded and shows as a
        // square sliver over the track's round end: any value shows at least
        // a round cap.
        const [w, h] = [box.get_width(), box.get_height()];
        const width = this._fraction > 0 ? Math.min(w, Math.max(h, Math.round(this._fraction * w))) : 0;
        fillBox.set_size(width, h);
        fill.allocate(fillBox);
    }
});

// A track with a colored fill.
class Bar {
    constructor(styleClass) {
        this.root = new St.Widget({
            style_class: `wst-track ${styleClass}`,
            layout_manager: new FillLayout(),
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._fill = new St.Widget({style_class: 'wst-fill wst-green'});
        this.root.add_child(this._fill);
    }

    setValue(fraction, lvl) {
        this.root.layout_manager.setFraction(fraction);
        this._fill.style_class = `wst-fill wst-${lvl}`;
    }

    destroy() {
        this._fill.destroy();
        this._fill = null;
        this.root.destroy();
        this.root = null;
    }
}

const Indicator = GObject.registerClass(
class Indicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.0, 'Wellbeing Screen Time Monitor');
        this._extension = extension;

        const box = new St.BoxLayout({style_class: 'wst-panel'});
        this._icon = new St.Icon({icon_name: 'org.gnome.Settings-wellbeing-symbolic', style_class: 'system-status-icon'});
        box.add_child(this._icon);
        this._ring = new Ring();
        this._panelBar = new Bar('wst-panel-bar');
        this._label = new St.Label({text: '…', style_class: 'wst-panel-time', y_align: Clutter.ActorAlign.CENTER});
        box.add_child(this._ring);
        box.add_child(this._panelBar.root);
        box.add_child(this._label);
        this.add_child(box);

        this._buildPopup();
    }

    destroy() {
        for (const bar of [this._panelBar, this._todayBar, ...this._dayRows.map(row => row.bar)])
            bar.destroy();
        this._panelBar = null;
        this._todayBar = null;
        this._dayRows = [];
        super.destroy();
    }

    // The options from the preferences window: the Wellbeing icon, which
    // gauge (circle, bar or none), the time with its format, color, weight
    // and size, and whether the dropdown lists the past days, weekends
    // included or not.
    applySettings(settings) {
        this._format = settings.get_string('time-format');
        this._mode = settings.get_string('gauge-mode');
        this._icon.visible = settings.get_boolean('show-icon');
        this._label.visible = settings.get_boolean('show-time');
        const color = TEXT_COLORS[settings.get_string('text-color')] ?? TEXT_COLORS.white;
        const bold = settings.get_boolean('text-bold');
        const size = settings.get_int('font-size');
        this._label.style = `color: ${color}; font-weight: ${bold ? 'bold' : 'normal'}; font-size: ${size}pt;`;
        const gauge = settings.get_string('gauge');
        this._ring.visible = gauge === 'circle';
        this._panelBar.root.visible = gauge === 'bar';
        this._days.visible = settings.get_boolean('show-past-days');
        this._businessDays = settings.get_boolean('business-days');
        this._daysTitle.text = `Last ${PAST_DAYS} days${this._businessDays ? ' · weekdays' : ''}`;
    }

    _buildPopup() {
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const popup = new St.BoxLayout({...VERTICAL, style_class: 'wst-popup', x_expand: true});
        item.add_child(popup);
        this.menu.addMenuItem(item);

        // Header: title and the daily limit.
        const header = new St.BoxLayout({...VERTICAL, style_class: 'wst-header'});
        header.add_child(new St.Label({text: 'Screen Time', style_class: 'wst-title'}));
        this._subtitle = new St.Label({text: '', style_class: 'wst-subtitle'});
        header.add_child(this._subtitle);
        popup.add_child(header);

        // Today: time, bar toward the limit, time left or over.
        const today = new St.BoxLayout({...VERTICAL, style_class: 'wst-today'});
        const row = new St.BoxLayout({style_class: 'wst-row'});
        row.add_child(new St.Label({text: 'Today', style_class: 'wst-today-name', x_expand: true}));
        this._todayTime = new St.Label({text: '—', style_class: 'wst-today-time'});
        row.add_child(this._todayTime);
        today.add_child(row);
        this._todayBar = new Bar('wst-today-track');
        today.add_child(this._todayBar.root);
        this._todayCaption = new St.Label({text: '', style_class: 'wst-caption'});
        today.add_child(this._todayCaption);
        popup.add_child(today);

        // Past days, newest first.
        const days = this._days = new St.BoxLayout({...VERTICAL, style_class: 'wst-days'});
        const daysHeader = new St.BoxLayout({style_class: 'wst-row'});
        this._daysTitle = new St.Label({text: `Last ${PAST_DAYS} days`, style_class: 'wst-section', x_expand: true});
        daysHeader.add_child(this._daysTitle);
        this._average = new St.Label({text: '', style_class: 'wst-caption'});
        daysHeader.add_child(this._average);
        days.add_child(daysHeader);
        this._dayRows = [];
        for (let i = 1; i <= PAST_DAYS; i++) {
            const dayRow = new St.BoxLayout({style_class: 'wst-day'});
            const name = new St.Label({style_class: 'wst-day-name', y_align: Clutter.ActorAlign.CENTER});
            const bar = new Bar('wst-day-track');
            const time = new St.Label({style_class: 'wst-day-time', y_align: Clutter.ActorAlign.CENTER});
            dayRow.add_child(name);
            dayRow.add_child(bar.root);
            dayRow.add_child(time);
            days.add_child(dayRow);
            this._dayRows.push({row: dayRow, name, bar, time});
        }
        popup.add_child(days);

        // Footer: last update and a way to the Wellbeing settings.
        const footer = new St.BoxLayout({style_class: 'wst-footer'});
        this._updated = new St.Label({text: '', style_class: 'wst-caption', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        footer.add_child(this._updated);
        const settings = new St.Button({label: 'Wellbeing settings', style_class: 'wst-link', can_focus: true});
        settings.connect('clicked', () => {
            this.menu.close();
            Util.spawn(['gnome-control-center', 'wellbeing']);
        });
        footer.add_child(settings);
        const prefs = new St.Button({
            child: new St.Icon({icon_name: 'emblem-system-symbolic', icon_size: 16}),
            style_class: 'wst-link',
            accessible_name: 'Preferences',
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        prefs.connect('clicked', () => {
            this.menu.close();
            this._extension.openPreferences();
        });
        footer.add_child(prefs);
        popup.add_child(footer);
    }

    // history: the session-active-history entries, or null when unreadable.
    update(history, limitSecs, limitEnabled, historyEnabled) {
        const now = new Date();
        const nowSecs = now.getTime() / 1000;
        const spans = activeSpans(history ?? [], nowSecs);
        const firstSecs = historyStart(history ?? []);

        const todaySecs = secondsBetween(spans, ...dayBounds(now));
        const todayLevel = level(todaySecs, limitSecs, this._mode);
        const goal = this._mode === 'goal';
        const known = history !== null && historyEnabled;

        this._label.text = known ? formatTime(todaySecs, this._format) : '—';
        this._ring.setValue(known && limitSecs > 0 ? todaySecs / limitSecs : 0, todayLevel);
        this._panelBar.setValue(known && limitSecs > 0 ? todaySecs / limitSecs : 0, todayLevel);

        this._subtitle.text = goal || !limitEnabled
            ? `Daily goal ${formatDuration(limitSecs)}${goal ? '' : ' · limit off'}`
            : `Daily limit ${formatDuration(limitSecs)}`;
        this._todayTime.text = known ? formatDuration(todaySecs) : '—';
        this._todayBar.setValue(known && limitSecs > 0 ? todaySecs / limitSecs : 0, todayLevel);
        if (!historyEnabled)
            this._todayCaption.text = 'Screen time history is off in Settings › Wellbeing';
        else if (history === null)
            this._todayCaption.text = 'No Wellbeing history to read yet';
        else if (goal)
            this._todayCaption.text = todaySecs < limitSecs ? `${formatDuration(limitSecs - todaySecs)} to go` : 'Goal reached';
        else if (todaySecs < limitSecs)
            this._todayCaption.text = `${formatDuration(limitSecs - todaySecs)} left`;
        else
            this._todayCaption.text = `${formatDuration(todaySecs - limitSecs)} over`;

        // Like the top bar gauge, each bar is full from the daily time on.
        // With business days only, Saturday and Sunday are hidden and left
        // out of the average.
        const past = this._dayRows.map((_, i) => {
            const [start, end] = dayBounds(now, i + 1);
            const weekday = new Date(start * 1000).getDay();
            const shown = !this._businessDays || (weekday !== 0 && weekday !== 6);
            const hasData = known && firstSecs !== null && firstSecs < end;
            return {start, shown, secs: hasData ? secondsBetween(spans, start, end) : null};
        });
        past.forEach(({start, shown, secs}, i) => {
            const row = this._dayRows[i];
            row.row.visible = shown;
            row.name.text = new Date(start * 1000).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric'});
            row.time.text = secs === null ? '—' : formatDuration(secs);
            row.bar.setValue(secs !== null && limitSecs > 0 ? secs / limitSecs : 0, level(secs ?? 0, limitSecs, this._mode));
        });
        const withData = past.filter(d => d.shown && d.secs !== null);
        this._average.text = withData.length
            ? `avg ${formatDuration(withData.reduce((sum, d) => sum + d.secs, 0) / withData.length)}`
            : '';

        this._updated.text = `Updated ${now.toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'})}`;
    }
});

export default class WellbeingScreenTimeExtension extends Extension {
    enable() {
        Gio._promisify(Gio.File.prototype, 'load_contents_async');
        this._file = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), ...HISTORY_FILE]));
        this._limits = new Gio.Settings({schema_id: 'org.gnome.desktop.screen-time-limits'});
        this._settings = this.getSettings();
        this._indicator = new Indicator(this);
        this._indicator.applySettings(this._settings);
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._settingsId = this._settings.connect('changed', () => {
            this._indicator.applySettings(this._settings);
            this._refresh();
        });
        this._limitsId = this._limits.connect('changed', () => this._refresh());
        this._menuId = this._indicator.menu.connect('open-state-changed', (_menu, open) => {
            if (open)
                this._refresh();
        });
        this._timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REFRESH_SECONDS, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
        this._refresh();
    }

    disable() {
        if (this._timerId)
            GLib.source_remove(this._timerId);
        this._timerId = null;
        this._limits?.disconnect(this._limitsId);
        this._limits = null;
        this._settings?.disconnect(this._settingsId);
        this._settings = null;
        this._indicator?.menu.disconnect(this._menuId);
        this._menuId = null;
        this._indicator?.destroy();
        this._indicator = null;
        this._file = null;
        this._warned = false;
    }

    async _refresh() {
        const file = this._file;
        let history = null;
        try {
            const [bytes] = await file.load_contents_async(null);
            const parsed = JSON.parse(new TextDecoder().decode(bytes));
            history = Array.isArray(parsed) ? parsed : null;
            this._warned = false;
        } catch (e) {
            // Warn once per failure streak, not on every refresh.
            if (!this._warned && !e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                console.warn(`Wellbeing Screen Time Monitor: cannot read ${file.get_path()}: ${e.message}`);
            this._warned = true;
        }
        // Disabled while the file was loading.
        if (!this._indicator || file !== this._file)
            return;
        this._indicator.update(
            history,
            this._limits.get_uint('daily-limit-seconds'),
            this._limits.get_boolean('daily-limit-enabled'),
            this._limits.get_boolean('history-enabled'));
    }
}
