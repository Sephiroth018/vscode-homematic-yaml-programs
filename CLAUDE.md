# CLAUDE.md — vscode-homematic-yaml-programs

Two parts: **General** applies to any project, **Project** to this one only; where it overrides a
General rule, it wins. Instructions never go in HTML comments; they're stripped before this file is
loaded.

@.claude/shared/general.md

# Project

A VS Code extension for editing the programs of a Homematic CCU as YAML files, with a language
server that validates them against the CCU's devices, channels, system variables and programs. The
YAML files in Git are the source of truth; the CCU is the deploy target.

**The target platform is OpenCCU**, with all its capabilities. Other CCUs (CCU3, debmatic) are
supported only as far as they have the same capabilities; nothing is restricted or adapted for
them.

**The README is bilingual**, English and German, overriding "English everywhere" for that file
only: the main audience is the German-speaking Homematic forum.

The language is TypeScript. The shared files have no TypeScript part yet: its rules are developed
here, in this Project part, as the project takes shape, and only then moved to
`claude-instructions` as its TypeScript part, which this file then imports.

## Verification

Not yet defined.

## Versioning

Not yet defined.
