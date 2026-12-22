# Contributing to Quick Image Cropper

Thank you for considering contributing to **Quick Image Cropper**.

## Development Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/modiprabal/vscode-image-cropper.git
   cd vscode-image-cropper
   ```
2. Verify script syntax:
   ```bash
   node --check extension.js && node --check media/cropper.js
   ```
3. Press `F5` in VS Code to launch an Extension Development Host, or package and install locally:
   ```bash
   npx -y @vscode/vsce package
   code --install-extension quick-image-cropper-*.vsix --force
   ```

## Pull Request Guidelines

- Branch off `main` using a descriptive branch name (`fix/...`, `feat/...`, or `chore/...`).
- Keep PRs focused and zero-dependency where possible.
- Reference related issues using `Closes #<issue-number>` in your PR description.
