// Preferences: how the time looks in the top bar, and what the dropdown
// shows.
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const COLORS = [['white', 'White'], ['grey', 'Grey']];
const FORMATS = [['hm', '08h40m'], ['colon-hm', '08:40']];
const GAUGES = [['circle', 'Circle'], ['bar', 'Bar'], ['none', 'None']];
const GAUGE_MODES = [['limit', 'Limit'], ['goal', 'Goal']];

// A drop-down row for a string key with a fixed list of [value, label].
function choiceRow(settings, key, title, choices, subtitle = null) {
    const row = new Adw.ComboRow({title, subtitle, model: Gtk.StringList.new(choices.map(([, label]) => label))});
    const sync = () => {
        row.selected = Math.max(0, choices.findIndex(([value]) => value === settings.get_string(key)));
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    row.connect('notify::selected', () => settings.set_string(key, choices[row.selected][0]));
    return row;
}

// An on/off row for a boolean key.
function switchRow(settings, key, title) {
    const row = new Adw.SwitchRow({title});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

export default class WellbeingScreenTimePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup({title: 'Top bar'});
        page.add(group);
        window.add(page);

        // In the order they appear in the top bar: icon, gauge, time.
        group.add(switchRow(settings, 'show-icon', 'Wellbeing icon'));
        group.add(choiceRow(settings, 'gauge', 'Gauge', GAUGES, 'Fills toward the Wellbeing daily limit'));
        group.add(choiceRow(settings, 'gauge-mode', 'Gauge mode', GAUGE_MODES,
            'Limit: green, then orange and red near it. Goal: red, orange, yellow, green once reached, then teal, blue and purple past it'));
        group.add(switchRow(settings, 'show-time', 'Time spent'));

        // The text options only matter while the time is shown.
        const formatRow = choiceRow(settings, 'time-format', 'Time format', FORMATS);
        const colorRow = choiceRow(settings, 'text-color', 'Text color', COLORS);
        const boldRow = switchRow(settings, 'text-bold', 'Bold text');
        const sizeRow = Adw.SpinRow.new_with_range(6, 24, 1);
        sizeRow.title = 'Font size';
        sizeRow.subtitle = 'In points';
        settings.bind('font-size', sizeRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        for (const row of [formatRow, colorRow, boldRow, sizeRow]) {
            settings.bind('show-time', row, 'sensitive', Gio.SettingsBindFlags.GET);
            group.add(row);
        }

        const menuGroup = new Adw.PreferencesGroup({title: 'Dropdown menu'});
        page.add(menuGroup);
        menuGroup.add(switchRow(settings, 'show-past-days', 'Last 7 days'));
        const businessRow = switchRow(settings, 'business-days', 'Business days only');
        businessRow.subtitle = 'Leave Saturday and Sunday out of the last 7 days and their average';
        settings.bind('show-past-days', businessRow, 'sensitive', Gio.SettingsBindFlags.GET);
        menuGroup.add(businessRow);
    }
}
