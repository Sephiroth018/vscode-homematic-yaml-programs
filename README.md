# Homematic YAML Programs

[English](#english) | [Deutsch](#deutsch)

## English

A VS Code extension for editing the programs of a Homematic CCU as YAML files: conditions,
triggers, actions, delays, sub-rules, time modules and scripts.

The YAML files in Git are the source of truth and the CCU is the deploy target. A language server
validates the files against the devices, channels, system variables and programs of the CCU.

The target platform is [OpenCCU](https://github.com/OpenCCU/OpenCCU), with all its capabilities.
Other CCUs (CCU3, debmatic) work only as far as they have the same capabilities; nothing is
restricted or adapted for them.

### Status

In planning. Nothing can be installed or used yet.

### Installation and usage

Not available yet.

### Building

There is nothing to build yet. The repository is an npm workspaces monorepo and needs Node.js 24
or later:

```sh
npm ci          # install the tooling
npm run check   # format check, type check, lint and tests, as CI runs them
npm run format  # format all files
```

A test CCU to develop against runs in a container; [test-ccu/README.md](test-ccu/README.md)
describes its setup:

```sh
npm run ccu:up    # start the test CCU
npm run ccu:seed  # create its system variables and devices
npm run ccu:down  # stop it
```

## Deutsch

Eine VS-Code-Erweiterung, mit der sich die Programme einer Homematic CCU als YAML-Dateien
bearbeiten lassen: Bedingungen, Auslöser, Aktivitäten, Verzögerungen, Sonst-Wenn-Regeln, Zeitmodule
und Skripte.

Die YAML-Dateien in Git sind die maßgebliche Quelle, die CCU ist das Ziel der Übertragung. Ein
Language Server prüft die Dateien gegen die Geräte, Kanäle, Systemvariablen und Programme der CCU.

Die Zielplattform ist [OpenCCU](https://github.com/OpenCCU/OpenCCU) mit all ihren Fähigkeiten.
Andere CCUs (CCU3, debmatic) funktionieren nur, soweit sie dieselben Fähigkeiten haben; für sie
wird nichts eingeschränkt oder angepasst.

### Status

In Planung. Es kann noch nichts installiert oder benutzt werden.

### Installation und Benutzung

Noch nicht verfügbar.

### Bauen

Es gibt noch nichts zu bauen. Das Repository ist ein npm-Workspaces-Monorepo und braucht Node.js 24
oder neuer:

```sh
npm ci          # Werkzeuge installieren
npm run check   # Formatprüfung, Typprüfung, Lint und Tests, wie sie die CI ausführt
npm run format  # alle Dateien formatieren
```

Eine Test-CCU für die Entwicklung läuft in einem Container; [test-ccu/README.md](test-ccu/README.md)
beschreibt ihre Einrichtung (auf Englisch):

```sh
npm run ccu:up    # Test-CCU starten
npm run ccu:seed  # ihre Systemvariablen und Geräte anlegen
npm run ccu:down  # Test-CCU stoppen
```

## AI disclaimer

This project is AI-assisted: [Claude Code](https://claude.com/claude-code) does most of the
implementation, under the direction and review of the maintainer. Commits written by Claude
carry a `Co-Authored-By: Claude` trailer, and everything it posts on GitHub is marked as
generated with Claude Code.
