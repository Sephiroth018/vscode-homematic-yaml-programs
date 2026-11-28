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

In development. The extension connects to a CCU; it shows nothing as YAML yet.

### Installation and usage

The extension isn't published yet; it runs from the source (see "Building"). It needs VS Code
1.146 or later.

Each CCU is a profile in the setting `homematicYamlPrograms.profiles`, in the user or the
workspace settings:

```json
"homematicYamlPrograms.profiles": [
  { "name": "Home", "url": "https://192.168.1.10", "username": "Admin" }
]
```

- **Homematic: Connect to CCU** logs in to a profile's CCU. It asks for the password the first
  time and keeps it in VS Code's secret storage, not in the settings. While connected, the
  extension renews the session; disconnecting or closing VS Code logs out. If the CCU refuses the
  login, the stored password stays, and the error offers to enter it anew or to forget it.
- **Homematic: Disconnect from CCU** logs out. The status bar shows the connection; clicking it
  connects or disconnects.
- **Homematic: Forget CCU Password** deletes a profile's stored password.

A CCU on `https` usually has a certificate it signed itself, which VS Code doesn't trust. Set
`"acceptsSelfSignedCertificate": true` in its profile to accept it. That accepts any certificate
for that CCU, so use it only in a network you trust.

### Building

The repository is an npm workspaces monorepo and needs Node.js 24.10 or later:

```sh
npm ci          # install the tooling
npm run check   # format check, type check, lint and tests, as CI runs them
npm run format  # format all files
npm run build -w packages/extension  # bundle the extension
```

To try the extension, open the repository in VS Code and start "Run Extension" in the Run and
Debug view: it builds the extension and opens a VS Code window with it.

A test CCU to develop against runs in a container; [test-ccu/README.md](test-ccu/README.md)
describes its setup:

```sh
npm run ccu:up    # start the test CCU
npm run ccu:seed  # create its system variables and devices
npm run test:e2e  # run the end-to-end tests against it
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

In Entwicklung. Die Erweiterung verbindet sich mit einer CCU; als YAML zeigt sie noch nichts.

### Installation und Benutzung

Die Erweiterung ist noch nicht veröffentlicht; sie läuft aus dem Quellcode (siehe „Bauen“). Sie
braucht VS Code 1.146 oder neuer.

Jede CCU ist ein Profil in der Einstellung `homematicYamlPrograms.profiles`, in den Benutzer- oder
den Arbeitsbereichseinstellungen:

```json
"homematicYamlPrograms.profiles": [
  { "name": "Home", "url": "https://192.168.1.10", "username": "Admin" }
]
```

- **Homematic: Connect to CCU** meldet sich an der CCU eines Profils an. Beim ersten Mal fragt es
  nach dem Passwort und legt es im Secret Storage von VS Code ab, nicht in den Einstellungen.
  Solange die Verbindung besteht, erneuert die Erweiterung die Sitzung; Trennen oder Schließen von
  VS Code meldet ab. Lehnt die CCU die Anmeldung ab, bleibt das gespeicherte Passwort erhalten,
  und die Fehlermeldung bietet an, es neu einzugeben oder zu vergessen.
- **Homematic: Disconnect from CCU** meldet ab. Die Statusleiste zeigt die Verbindung; ein Klick
  darauf verbindet oder trennt.
- **Homematic: Forget CCU Password** löscht das gespeicherte Passwort eines Profils.

Eine CCU unter `https` hat meist ein selbst signiertes Zertifikat, dem VS Code nicht vertraut. Mit
`"acceptsSelfSignedCertificate": true` im Profil wird es akzeptiert. Das akzeptiert für diese CCU
jedes Zertifikat, also nur in einem vertrauenswürdigen Netz verwenden.

### Bauen

Das Repository ist ein npm-Workspaces-Monorepo und braucht Node.js 24.10 oder neuer:

```sh
npm ci          # Werkzeuge installieren
npm run check   # Formatprüfung, Typprüfung, Lint und Tests, wie sie die CI ausführt
npm run format  # alle Dateien formatieren
npm run build -w packages/extension  # die Erweiterung bündeln
```

Zum Ausprobieren das Repository in VS Code öffnen und im Bereich „Ausführen und Debuggen“ „Run
Extension“ starten: Das baut die Erweiterung und öffnet ein VS-Code-Fenster mit ihr.

Eine Test-CCU für die Entwicklung läuft in einem Container; [test-ccu/README.md](test-ccu/README.md)
beschreibt ihre Einrichtung (auf Englisch):

```sh
npm run ccu:up    # Test-CCU starten
npm run ccu:seed  # ihre Systemvariablen und Geräte anlegen
npm run test:e2e  # die End-to-End-Tests gegen sie ausführen
npm run ccu:down  # Test-CCU stoppen
```

## AI disclaimer

This project is AI-assisted: [Claude Code](https://claude.com/claude-code) does most of the
implementation, under the direction and review of the maintainer. Commits written by Claude
carry a `Co-Authored-By: Claude` trailer, and everything it posts on GitHub is marked as
generated with Claude Code.
