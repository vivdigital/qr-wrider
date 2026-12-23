# Changelog

All notable changes to QR Wrider are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.1] - 2026-12-23

### Fixed

- Right padding was being eaten because grid/flex children (long select
  options, color rows) stretched the popup past its set width. Children now
  have `min-width: 0` and the popup is a clean 380px with 12px padding.

## [0.2.0] - 2026-12-23

### Changed

- Back to the narrow popup Fayez preferred, with Download/Copy beside the
  172px preview instead of below the controls, single-line URL box, hint in
  the header, and proper right-side padding.

## [0.1.1] - 2026-12-23

### Changed

- Compact two-column popup (560px wide): single-line URL box, smaller
  192px preview on the left with Download/Copy under it, all controls on
  the right. Everything fits without scrolling.

## [0.1.0] - 2026-12-23

### Added

- First release. One-click QR code for the current page, ported from the
  Avabi QR studio (vivdigital/avabi).
- Editable text with link/plain-text hints and capacity errors.
- Color presets plus custom foreground/background (picker + hex) with a
  low-contrast warning.
- Square/rounded/circle modules and corners, error correction L/M/Q/H,
  export sizes 128–1024 px.
- Center logo from an uploaded image or the site's favicon, 15–35% size,
  with error correction nudged up automatically.
- Download PNG (named after the site) and copy image to clipboard.
- Right-click menus for page, link, selected text and image.
- Keyboard shortcut Ctrl+Shift+Q (Cmd+Shift+Q on macOS).
- Settings persisted locally; minimal permissions (activeTab, contextMenus,
  storage, favicon), no host access, fully offline.
