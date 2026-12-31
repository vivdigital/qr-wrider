# Changelog

All notable changes to QR Wrider are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.9] - 2026-12-31

### Added

- Added a Report a problem link at the bottom that opens a prefilled GitHub issue for you to review and submit.

## [0.3.8] - 2026-12-31

### Fixed

- Codes with a center logo always use High error correction in previews, PNG, and SVG exports.
- A notice appears when the foreground is lighter than the background, which can make printed codes harder to scan.
- The logo size slider repaints only when its value changes.

## [0.3.7] - 2026-12-30

### Fixed

- Center logo no longer carries over when the URL or text changes. Opening the
  popup on another page or editing the content clears the logo (uploaded or
  favicon) and resets logo size. Logos still loading for previous content are
  discarded. Colors, shapes, error correction, and export size are preserved.

## [0.3.6] - 2026-12-29

### Changed

- Brighter, larger toolbar icons in Wrider crimson.

## [0.3.5] - 2026-12-27

### Added

- Added a gentle, optional review invitation at the bottom of the popup: "Enjoying QR Wrider? Help others find it" with a muted crimson Rate button (opens the Chrome Web Store reviews page in a new tab) and a dismiss button. It appears only after at least 3 days and 5 uses, never on first launch, never blocks any feature, and never appears again once dismissed or once Rate is clicked. No new permissions; the counts stay in local storage. Shown only when installed from the Chrome Web Store, so unpacked copies never link to a missing listing.

## [0.3.4] - 2026-12-27

### Changed

- High-contrast v2 16px and 32px toolbar icons: solid white silhouettes with vivid Wrider Red scanner bars and a thin dark outline, so the icon stands out on black, dark, and light Chrome toolbars. The 48px and 128px dark-tile badges are unchanged.

## [0.3.3] - 2026-12-26

### Changed

- New full-bleed 16px and 32px toolbar icons, so the icon reads clearly on dark and light Chrome toolbars. The 48px and 128px dark-tile badges are unchanged.

## [0.3.2] - 2026-12-26

### Changed

- Applied the finalized Wrider Family Style Guide: italic bold Wrider wordmark, cool crimson 9-LED Wrider Scanner, Neutral Obsidian surfaces, Machined Soft-Square controls, and muted crimson buttons.

## [0.3.1] - 2026-12-24

### Changed

- Replaced the extension icons with the Wrider Scanner icon set: `icons/icon16.png`, `icons/icon32.png`, `icons/icon48.png`, `icons/icon128.png`.
- Added the master vector source `icons/icon.svg` (not included in the release zip).

## [0.3.0] - 2026-12-23

### Added

- Committed generated extension icons on the Obsidian background, plus a GitHub
  Actions CI and tag-based release workflow.
- **Download SVG** export: vector output matching module/corner styles, colors,
  quiet zone and optional embedded logo.
- `:focus-visible` keyboard focus outlines and a link to the
  [Wrider Privacy Policy](https://wrider.dev/privacy/).
- Status notes for exports larger than the chosen size, logos too large to save
  across sessions, and error correction auto-raised to H when a logo is added.

### Changed

- The text box is now a compact auto-fitting `<textarea>`, so multi-line
  selections and vCards keep their line breaks.
- User text is encoded exactly as entered; only whitespace-only input counts as
  empty (download names are still trimmed).
- Updated the popup and icons to the Wrider **Obsidian** palette (`#121212` /
  `#1a1a1a` / `#1f1f1f` / `#f5f5f5`) with the Wrider Red accent; the Wrider color
  preset background is now `#121212`.
- macOS shortcut changed from Command+Shift+Q (system Log Out) to Option+Shift+Q.
- Right-click menu text is chosen by the clicked menu item and expires after two
  minutes if the popup never opens.

### Fixed

- The logo size slider stayed visible with no logo because a CSS `display`
  rule overrode the `hidden` attribute.
- "QR Wrider" and the header hint wrapped awkwardly in the popup and fallback tab.
- The empty preview showed a broken-image icon or a stale dimmed QR; it now shows
  a clean placeholder.
- Right-click menus are cleared before being recreated on install/update.

## [0.2.1] - 2026-12-23

### Fixed

- Right padding was being eaten because grid/flex children (long select
  options, color rows) stretched the popup past its set width. Children now
  have `min-width: 0` and the popup is a clean 380px with 12px padding.

## [0.2.0] - 2026-12-23

### Changed

- Back to the narrow popup, with Download/Copy beside the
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
