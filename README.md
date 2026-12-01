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

In development. The extension connects to a CCU and shows its devices; it shows nothing as YAML
yet.

### Installation and usage

The extension isn't published yet; it runs from the source (see "Building"). It needs VS Code
1.146 or later.

The extension is available in English and German: it is German when VS Code's display language is
German, and English for any other.

Each CCU is a profile: its name, its address (such as `192.168.1.10`) and the user to log
in as. The Homematic view in the activity bar lists the profiles under "CCU Profiles", with their
actions next to each one; **Homematic: Show CCU Profiles** opens it.

- **Homematic: Add CCU Profile** asks for a new profile's values one at a time and connects to it,
  or offers to while connected to another CCU;
  **Homematic: Edit CCU Profile** and **Homematic: Remove CCU Profile** change or remove one.
  Changing or removing the profile connected to logs out.
- **Homematic: Connect to CCU** logs in to a profile's CCU. It asks for the password the first
  time and keeps it in VS Code's secret storage, not in the settings. While connected, the
  extension renews the session; disconnecting or closing VS Code logs out. If the CCU refuses the
  login, the stored password stays, and the error offers to enter it anew or to remove it.
- **Homematic: Disconnect from CCU** logs out. The status bar shows the connection; clicking it
  connects or disconnects.
- **Homematic: Remove CCU Password** deletes a profile's stored password.

The address is a host, optionally with a port (`192.168.1.10`, `ccu.local:8443`), or a full URL.
Without `http://` or `https://`, adding or editing a profile asks for the protocol.

A CCU on `https` usually has a certificate it signed itself, which VS Code doesn't trust. Adding
or editing a profile on `https` asks whether to accept it, and a connection that
fails on it offers to accept it from then on. That accepts any
certificate for that CCU, so use it only in a network you trust.

The profiles are kept in the setting `homematicYamlPrograms.profiles`, in the user settings or, if
the workspace settings have it, there. **Homematic: Edit CCU Profiles in settings.json** opens it.

While connected, the "Devices" view of the Homematic view lists the CCU's devices with their
channels and datapoints, each datapoint with its value type in HM Script's types or its value list, its range and unit
where it has them, and whether it sends events. Under "Methods", each device and channel lists the
methods HM Script offers on it, with their parameters and return types; a datapoint lists those
that read and write its value, and under "General" the others. All of it is loaded on connecting. **Homematic: Refresh Inventory**,
also in the view's title, loads it again; the view shows what it had until the new one has arrived,
and what was expanded stays so. Disconnecting clears the view.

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

To try it in German, `npm run extension:german` builds it and starts a separate VS Code with German
as its display language, with its own settings in `.vscode-test/` and without the debugger. It
needs VS Code's German Language Pack installed and the `code` command on the path. The first start
only registers the language pack and is still English; from the second start on it is German.

A test CCU to develop against runs in a container; [test-ccu/README.md](test-ccu/README.md)
describes its setup:

```sh
npm run ccu:up    # start the test CCU
npm run ccu:seed  # create its system variables and devices
npm run ccu:cert  # give its https a certificate from a test CA (ccu:cert:remove undoes it)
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

In Entwicklung. Die Erweiterung verbindet sich mit einer CCU und zeigt ihre Geräte; als YAML zeigt
sie noch nichts.

### Installation und Benutzung

Die Erweiterung ist noch nicht veröffentlicht; sie läuft aus dem Quellcode (siehe „Bauen“). Sie
braucht VS Code 1.146 oder neuer.

Die Erweiterung gibt es auf Englisch und Deutsch: Sie ist deutsch, wenn die Anzeigesprache von
VS Code Deutsch ist, und englisch bei jeder anderen.

Jede CCU ist ein Profil: sein Name, die Adresse der CCU (etwa `192.168.1.10`) und der
Benutzer, als der sich die Erweiterung anmeldet. Die Ansicht „Homematic“ in der Aktivitätsleiste
listet die Profile unter „CCU-Profile“, mit ihren Aktionen neben jedem Profil;
**Homematic: CCU-Profile anzeigen** öffnet sie.

- **Homematic: CCU-Profil hinzufügen** fragt die Werte eines neuen Profils nacheinander ab und
  verbindet sich damit, oder bietet es an, solange eine andere CCU verbunden ist;
  **Homematic: CCU-Profil bearbeiten** und **Homematic: CCU-Profil entfernen** ändern oder
  entfernen eines. Ändern oder Entfernen des verbundenen Profils meldet ab.
- **Homematic: Mit CCU verbinden** meldet sich an der CCU eines Profils an. Beim ersten Mal fragt es
  nach dem Passwort und legt es im Secret Storage von VS Code ab, nicht in den Einstellungen.
  Solange die Verbindung besteht, erneuert die Erweiterung die Sitzung; Trennen oder Schließen von
  VS Code meldet ab. Lehnt die CCU die Anmeldung ab, bleibt das gespeicherte Passwort erhalten,
  und die Fehlermeldung bietet an, es neu einzugeben oder zu verwerfen.
- **Homematic: Von CCU trennen** meldet ab. Die Statusleiste zeigt die Verbindung; ein Klick
  darauf verbindet oder trennt.
- **Homematic: CCU-Passwort verwerfen** löscht das gespeicherte Passwort eines Profils.

Die Adresse ist ein Host, wahlweise mit Port (`192.168.1.10`, `ccu.local:8443`), oder eine
vollständige URL. Ohne `http://` oder `https://` fragt die Erweiterung beim Anlegen oder Bearbeiten
eines Profils nach dem Protokoll.

Eine CCU unter `https` hat meist ein selbst signiertes Zertifikat, dem VS Code nicht vertraut. Beim
Anlegen oder Bearbeiten eines Profils unter `https` fragt die Erweiterung, ob es
akzeptiert werden soll, und eine daran scheiternde Verbindung bietet an, es ab dann zu akzeptieren.
Das akzeptiert für diese CCU jedes Zertifikat, also nur in einem
vertrauenswürdigen Netz verwenden.

Die Profile stehen in der Einstellung `homematicYamlPrograms.profiles`, in den
Benutzereinstellungen oder, wenn die Arbeitsbereichseinstellungen sie haben, dort.
**Homematic: CCU-Profile in settings.json bearbeiten** öffnet sie.

Solange die Verbindung besteht, listet die Ansicht „Geräte“ unter „Homematic“ die Geräte der CCU
mit ihren Kanälen und Datenpunkten, jeden Datenpunkt mit seinem Werttyp in den Typen von HM-Skript oder seiner Werteliste,
Wertebereich und Einheit, soweit er sie hat, und ob er Ereignisse meldet. Unter „Methoden“ listet
jedes Gerät und jeder Kanal die Methoden, die HM-Skript für ihn bietet, mit ihren Parametern und
Rückgabetypen; ein Datenpunkt listet die, die seinen Wert lesen und schreiben, und unter „Allgemein“
die übrigen. Alles wird beim Verbinden geladen.
**Homematic: Inventar neu laden**, auch in der Titelleiste der Ansicht, lädt es erneut; bis das neue
Inventar da ist, zeigt die Ansicht das bisherige, und Aufgeklapptes bleibt aufgeklappt. Trennen
leert die Ansicht.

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

Zum Ausprobieren auf Deutsch baut `npm run extension:german` die Erweiterung und startet ein
separates VS Code mit Deutsch als Anzeigesprache, mit eigenen Einstellungen in `.vscode-test/` und
ohne Debugger. Dafür muss das deutsche Sprachpaket von VS Code installiert und der Befehl `code` im
Pfad sein. Der erste Start registriert nur das Sprachpaket und ist noch englisch; ab dem zweiten
Start ist es deutsch.

Eine Test-CCU für die Entwicklung läuft in einem Container; [test-ccu/README.md](test-ccu/README.md)
beschreibt ihre Einrichtung (auf Englisch):

```sh
npm run ccu:up    # Test-CCU starten
npm run ccu:seed  # ihre Systemvariablen und Geräte anlegen
npm run ccu:cert  # ihrem https ein Zertifikat einer Test-CA geben (ccu:cert:remove macht es rückgängig)
npm run test:e2e  # die End-to-End-Tests gegen sie ausführen
npm run ccu:down  # Test-CCU stoppen
```

## AI disclaimer

This project is AI-assisted: [Claude Code](https://claude.com/claude-code) does most of the
implementation, under the direction and review of the maintainer. Commits written by Claude
carry a `Co-Authored-By: Claude` trailer, and everything it posts on GitHub is marked as
generated with Claude Code.
