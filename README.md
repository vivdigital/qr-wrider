# QR Wrider

A QR code for the page you're on, in one click. Click the icon and the
current tab's URL is already encoded — style it, download the PNG or SVG, or
copy the image. Free, local, no account.

The QR studio is ported from [Avabi](https://github.com/vivdigital/avabi),
the QR generator web app.

## Features

- **One click from any page** — popup opens with the tab URL encoded
  (Ctrl+Shift+Q, or Option+Shift+Q on macOS, works too)
- Editable multi-line text, so it doubles as a general QR maker and keeps
  line breaks in vCards and multi-line selections
- Color presets (Classic, Ink, Night, Ember, Wrider) plus custom
  foreground/background with hex entry, a low-contrast warning, and a printing notice for light-on-dark colors
- Square / rounded / circle modules and corner styles
- Error correction L/M/Q/H (High while a center logo is set), export sizes 128–1024 px
- **Center logo** — upload an image or use the site's favicon, size 15–35%. The logo is cleared when the URL or text changes.
  (error correction is nudged up automatically)
- **Download PNG** or **SVG** (named after the site) and **copy image** to
  clipboard
- Right-click menus: QR code for this page / link / selected text / image
- Settings remembered between uses

## Privacy

Minimal permissions: `activeTab` (the current tab's URL, only when you
click), `contextMenus`, `storage`, `favicon`. No host permissions, no
automatic network calls. Your QR codes and content stay on your machine. See the
[Wrider Privacy Policy](https://wrider.dev/privacy/).

If you choose **Report a problem**, QR Wrider opens a prefilled GitHub issue containing your note, the extension name, its version and your browser. The extension does not add page URLs, page content or browsing history. Nothing is opened until you press Send, and the issue is published only when you submit it on GitHub. GitHub handles the visit under its own privacy policy.

On `chrome://` pages and the Chrome Web Store, Chrome does not share the
tab URL, so the popup opens with an empty text box there.

## Develop

```
npm test                 # unit tests (QR core, SVG export, packaging)
npm run validate         # manifest/icon/file checks
npm run pack             # build qr-wrider.zip
npm run icons            # regenerate icons (needs Pillow)
```

## Credits and license

Apache-2.0. QR studio ported from Avabi (MIT). QR matrix generation by
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
(MIT, Kazuhiko Arase), vendored in `vendor/qrcode.js`.
Part of the Wrider family with
[Dark Wrider](https://github.com/vivdigital/dark-wrider),
[Deal Wrider](https://github.com/vivdigital/deal-wrider) and
[Phone Wrider](https://github.com/vivdigital/phone-wrider).
