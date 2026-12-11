// Preferences: how the time looks in the top bar.
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const GAUGES = [['circle', 'Circle'], ['bar', 'Bar'], ['none', 'None']];

export default class WellbeingScreenTimePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup({title: 'Top bar'});
        page.add(group);
        window.add(page);

        // Text color: a color button, and a reset back to the theme's color.
        const colorRow = new Adw.ActionRow({title: 'Text color'});
        const colorButton = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({with_alpha: false}),
            valign: Gtk.Align.CENTER,
        });
        const reset = new Gtk.Button({
            icon_name: 'edit-undo-symbolic',
            tooltip_text: 'Use the theme color',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        colorRow.add_suffix(reset);
        colorRow.add_suffix(colorButton);
        group.add(colorRow);

        // Showing the setting on the button must not store it back.
        let syncing = false;
        const syncColor = () => {
            const value = settings.get_string('text-color');
            const rgba = new Gdk.RGBA();
            if (!value || !rgba.parse(value))
                rgba.parse('white');
            syncing = true;
            colorButton.rgba = rgba;
            syncing = false;
            colorRow.subtitle = value || 'Theme color';
            reset.sensitive = !!value;
        };
        syncColor();
        settings.connect('changed::text-color', syncColor);
        colorButton.connect('notify::rgba', () => {
            if (!syncing)
                settings.set_string('text-color', colorButton.rgba.to_string());
        });
        reset.connect('clicked', () => settings.set_string('text-color', ''));

        // Bold text.
        const boldRow = new Adw.SwitchRow({title: 'Bold text'});
        settings.bind('text-bold', boldRow, 'active', 0);
        group.add(boldRow);

        // Gauge type.
        const gaugeRow = new Adw.ComboRow({
            title: 'Gauge',
            subtitle: 'Fills toward the Wellbeing daily limit',
            model: Gtk.StringList.new(GAUGES.map(([, label]) => label)),
        });
        const syncGauge = () => {
            gaugeRow.selected = Math.max(0, GAUGES.findIndex(([id]) => id === settings.get_string('gauge')));
        };
        syncGauge();
        settings.connect('changed::gauge', syncGauge);
        gaugeRow.connect('notify::selected', () =>
            settings.set_string('gauge', GAUGES[gaugeRow.selected][0]));
        group.add(gaugeRow);
    }
}
