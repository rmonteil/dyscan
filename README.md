# Dyscan

Dyscan is a free, mobile-first web app that helps dyslexic readers. Take a photo of a document or import a batch of images and PDFs: Dyscan finds the text, erases it and redraws it in place in a dyslexia-friendly font (OpenDyslexic, Lexend, Atkinson Hyperlegible), keeping the original layout and pictures. Documents can be printed, saved as PDF, shared and kept in a history.

- **No account required.** Everything runs and stays on your device. Signing in (email magic link or Google) only syncs your documents across devices.
- **No AI services, no cost.** Text recognition runs in the browser with open-source tools (Tesseract.js, pdf.js).
- **English and French** interface.
- **Accessible**: every screen is checked against WCAG 2.2 AA in CI, and exported PDFs keep an invisible text layer for screen readers.
- **Works offline** once loaded: saved documents open without a network.

Live at [dyscan.robinmonteil.fr](https://dyscan.robinmonteil.fr) (under construction).

## Tech stack

- Vue 3, TypeScript (strict), Vite, Vue Router, vue-i18n, installable PWA (vite-plugin-pwa)
- Quality: ESLint, Prettier, Vitest, Playwright, GitHub Actions
- On-device OCR and rendering: Tesseract.js, pdf.js, Canvas 2D (own inpainting and text fitting)
- Local storage: IndexedDB (Dexie)
- Sync: Supabase (Postgres with row-level security, Storage, Auth), Resend for sign-in emails
- Hosting: Netlify

## Roadmap

| Milestone             | Scope                                                             | Status      |
| --------------------- | ----------------------------------------------------------------- | ----------- |
| 0. Foundation         | Project setup, CI, i18n, PWA shell, deployment                    | Done        |
| 1. Capture            | Camera and batch import of images and PDFs, reorder, rotate, crop | Done        |
| 2. OCR                | On-device text recognition with positions                         | Done        |
| 3. Rendering          | Erase and redraw text on the original image, reading view, print  | Done        |
| 4. Local history      | **MVP**: history, search, rename, delete, privacy page            | Done        |
| 5. Accounts and sync  | Magic link, Google sign-in, Supabase sync                         | Not started |
| 6. Sharing and export | PDF export with a text layer, native share, expiring public links | Links to do |
| 7. Polish             | Accessibility audit, offline mode, manual block adjustment        | In progress |

## Getting started

Requirements: Node.js 22 or later.

```sh
npm install
npm run dev           # start the dev server
npm run build         # type-check and build for production
npm run preview       # serve the production build
npm run lint          # ESLint
npm run format        # Prettier
npm run test:unit     # Vitest
npm run test:e2e      # Playwright (run `npx playwright install chromium` once)
```

Copy `.env.example` to `.env.local` when you need the Supabase settings (milestone 5 onwards). Never commit secrets.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Dyscan is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

Copyright (C) 2026 Robin Monteil

The bundled reading fonts (OpenDyslexic, Lexend, Atkinson Hyperlegible Next) keep their own license, the SIL Open Font License 1.1. Other dependencies keep their own licenses (MIT, Apache-2.0, BSD, ISC), all compatible with the GPL.
