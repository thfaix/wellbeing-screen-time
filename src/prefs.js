// Preferences: how the time looks in the top bar.
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const COLORS = [['white', 'White'], ['grey', 'Grey']];
const GAUGES = [['circle', 'Circle'], ['bar', 'Bar'], ['none', 'None']];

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

export default class WellbeingScreenTimePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup({title: 'Top bar'});
        page.add(group);
        window.add(page);

        group.add(choiceRow(settings, 'text-color', 'Text color', COLORS));

        const boldRow = new Adw.SwitchRow({title: 'Bold text'});
        settings.bind('text-bold', boldRow, 'active', 0);
        group.add(boldRow);

        group.add(choiceRow(settings, 'gauge', 'Gauge', GAUGES, 'Fills toward the Wellbeing daily limit'));
    }
}
