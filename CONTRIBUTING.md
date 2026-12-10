# Contributing to Dyscan

Thanks for your interest in Dyscan! Contributions of all kinds are welcome: bug reports, ideas, translations and code.

## Ground rules

- **English only** in the repository: code, comments, commit messages, pull requests and documentation.
- **User-facing text goes through i18n.** Add every string to both `src/locales/en.json` and `src/locales/fr.json`; never hard-code UI text.
- **Free and private by design.** Do not add paid services or calls to AI/LLM APIs. Documents are processed on the user's device.
- **No secrets in the repository.** Configuration goes in environment variables; document new ones in `.env.example`.
- **TypeScript strict.** Avoid `any` and non-null assertions; `npm run build` must pass.

## Workflow

1. Fork the repository and create a branch from `main`.
2. Run `npm install`, then `npm run dev`.
3. Keep pull requests small and focused, with a clear description of what changes and why.
4. Before opening the pull request, make sure `npm run lint`, `npm run format:check`, `npm run test:unit`, `npm run build` and `npm run test:e2e` pass. CI runs the same checks.

## Commit messages

Use short, imperative messages in English, for example `Add batch image import`.

## License

By contributing, you agree that your contributions are licensed under the [GNU General Public License v3.0 or later](LICENSE). Only add dependencies whose license is compatible with the GPL v3 (for example MIT, BSD, ISC, Apache-2.0, MPL-2.0, LGPL), and fonts under the SIL Open Font License.

## Reporting issues

Open a GitHub issue with steps to reproduce, the expected and actual behavior, and your device and browser. Please do not attach documents containing personal data.
