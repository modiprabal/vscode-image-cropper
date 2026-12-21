<p align="center">
  <img src="media/icon.png" alt="Quick Image Cropper icon" width="96" height="96" />
</p>

<h1 align="center">Quick Image Cropper</h1>

<p align="center">
  Fast, zero-dependency, 100% offline visual image cropper built right into VS Code.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=modiprabal.quick-image-cropper">
    <img src="https://img.shields.io/visual-studio-marketplace/v/modiprabal.quick-image-cropper?label=VS%20Code%20Marketplace&color=0ea5e9" alt="VS Code Marketplace Version" />
  </a>
  <a href="https://marketplace.visualstudio.com/items?itemName=modiprabal.quick-image-cropper">
    <img src="https://img.shields.io/visual-studio-marketplace/i/modiprabal.quick-image-cropper?color=38bdf8" alt="VS Code Marketplace Installs" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="Zero Dependencies" />
</p>

---

Stop switching out of your editor just to crop a screenshot, resize a README asset, or frame a reference image. **Quick Image Cropper** opens a responsive, native-themed visual cropper directly inside VS Code (and VS Code-based editors like Cursor, Windsurf, and Antigravity) with zero external dependencies and 100% local processing.

## Features

- **Instant access**: Right-click any image in the Explorer and choose **Quick Image Cropper**, click the crop icon (`$(crop)`) in an open image tab, or use **Open With... -> Quick Image Cropper**.
- **Copy directly to clipboard**: Right-click anywhere on the canvas and choose **Copy Cropped Image**, press `Cmd/Ctrl + C`, or click **Copy** to grab the cropped selection as a PNG without creating a file.
- **Universal + AI-friendly presets**: Ships with common web, social, presentation, and AI-generation aspect ratios (`1:1`, `16:9`, `4:3`, `4:5`, `2:3`, `3:2`, `9:16`, plus `Free`), all customizable in `settings.json`.
- **Precision framing tools**: Drag and resize the crop box with live pixel dimensions, zoom with the mouse wheel, pan with `Space + Drag`, toggle a rule-of-thirds grid, rotate 90 degrees, flip horizontally, swap preset orientation (`Swap W/H`), expand to `Max Fit`, or `Auto-Match` the closest preset.
- **Two export sizing modes**:
  - **Exact Preset**: Resizes the cropped area to the preset's exact pixel dimensions (for example, `1024 x 1024` or `1920 x 1080`).
  - **Native Crop**: Preserves the original cropped pixel resolution at the locked aspect ratio.
- **Format & quality control**: Export as lossless **PNG**, **JPEG**, or **WebP** with adjustable compression quality, or automatically match the original file format.
- **Safe file saving**: **Save as New** (with auto-suggested filenames and automatic collision avoidance) or **Overwrite Existing** (with optional confirmation and strict format protection so mismatched bytes are never written to an existing extension).
- **Works everywhere**: Full URI support for local workspaces, Remote-SSH, WSL, and GitHub Codespaces.

## Installation

### VS Code Marketplace

1. Open **Extensions** (`Cmd+Shift+X` / `Ctrl+Shift+X`).
2. Search for **Quick Image Cropper** (`modiprabal.quick-image-cropper`).
3. Click **Install**.

Or install from the Quick Open bar (`Cmd+P` / `Ctrl+P`):

```text
ext install modiprabal.quick-image-cropper
```

### Install from VSIX (VS Code / Cursor / Antigravity / VSCodium)

Download a `.vsix` release (or package locally with `npx @vscode/vsce package`), then open **Extensions -> `...` -> Install from VSIX...**, or run:

```bash
code --install-extension quick-image-cropper-0.1.0.vsix
```

## Quick Start

1. **Open**: Right-click any image in the Explorer -> **Quick Image Cropper** (or click the crop icon in an image editor tab).
2. **Frame**: Pick an aspect ratio preset (or **Free**), drag/resize the crop box, zoom with the scroll wheel, and pan with `Space + Drag`.
3. **Export**:
   - **Copy**: Right-click -> **Copy Cropped Image** (or `Cmd/Ctrl + C`) to paste straight into docs, chat, or design tools.
   - **Save as New**: Click **Save as New** (or `Cmd/Ctrl + S`) to save alongside the original image.
   - **Overwrite**: Click **Overwrite Existing** to replace the original file in place.

## Default Presets

| Preset | Aspect Ratio | Exact Preset Size | Common Use |
| :--- | :---: | :---: | :--- |
| **1:1 Square** | `1:1` | `1024 x 1024` | Avatars, thumbnails, square AI generation |
| **16:9 Widescreen** | `16:9` | `1920 x 1080` | Presentations, docs banners, video thumbnails |
| **4:3 Standard** | `4:3` | `1280 x 960` | Documentation screenshots, slides |
| **4:5 Portrait** | `4:5` | `1080 x 1350` | Social portrait posts |
| **2:3 Portrait** | `2:3` | `832 x 1248` | Portrait photos, Draw Things / ComfyUI |
| **3:2 Landscape** | `3:2` | `1248 x 832` | Standard camera landscape, AI workflows |
| **9:16 Vertical** | `9:16` | `1080 x 1920` | Mobile previews, vertical stories |
| **Free** | Unlocked | Native crop size | Arbitrary selection cropping |

## Keyboard Shortcuts & Controls

| Action | Shortcut / Gesture |
| :--- | :--- |
| Copy cropped image to clipboard | `Cmd/Ctrl + C` or Right-click -> **Copy Cropped Image** |
| Save as New | `Cmd/Ctrl + S` or Right-click -> **Save as New** |
| Zoom in / out | `Mouse Wheel`, `+`, or `-` |
| Pan viewport | `Space + Drag` or Middle-click drag |
| Fit image to view | `0` |
| Toggle rule-of-thirds grid | `G` |
| Swap preset width & height | `F` |
| Reset crop, rotation, flip & zoom | `R` |

## Configuration

All settings live under `quickImageCropper.*` in VS Code Settings:

| Setting | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `quickImageCropper.presets` | `array` | 7 built-in presets | Custom aspect ratio and pixel size presets shown in the toolbar. |
| `quickImageCropper.defaultExportMode` | `"exact" \| "native"` | `"exact"` | Default sizing mode when opening an image. |
| `quickImageCropper.confirmOverwrite` | `boolean` | `true` | Show a confirmation dialog before overwriting an existing file. |

### Custom Presets Example

You can tailor `quickImageCropper.presets` in `settings.json` for your own workflow (for example, custom Draw Things or ComfyUI resolutions):

```json
{
  "quickImageCropper.presets": [
    { "id": "2x3-final", "label": "2:3 Final", "width": 832, "height": 1248, "suffix": "2x3_832x1248" },
    { "id": "2x3-highres", "label": "2:3 HighRes", "width": 1024, "height": 1536, "suffix": "2x3_1024x1536" },
    { "id": "1x1-square", "label": "1:1 Square", "width": 1024, "height": 1024, "suffix": "1x1_1024x1024" }
  ]
}
```

## Supported Formats

| Operation | Supported Formats |
| :--- | :--- |
| **Open & Crop** | PNG, JPEG (`.jpg`, `.jpeg`), WebP, BMP, GIF, AVIF |
| **Export / Save as New** | PNG, JPEG, WebP |
| **Copy to Clipboard** | PNG |
| **Overwrite Existing** | PNG, JPEG, WebP *(other formats use Save as New to prevent format mismatch)* |

## Privacy & Security

- **100% offline**: All image decoding, cropping, and encoding runs locally via HTML5 Canvas inside the VS Code Webview.
- **Zero telemetry & zero network requests**: No analytics, no external CDNs, and no third-party runtime dependencies.
- **Strict Content Security Policy**: Nonce-gated scripts and `default-src 'none'`.

## Local Development & Contributing

Contributions, bug reports, and feature requests are welcome!

```bash
git clone https://github.com/modiprabal/vscode-image-cropper.git
cd vscode-image-cropper
```

1. Open the folder in VS Code and press `F5` to launch an **Extension Development Host**.
2. Right-click any image in the test window and select **Quick Image Cropper**.
3. Package a local `.vsix` build:
   ```bash
   npx --yes @vscode/vsce package
   ```

Found a bug or have an idea? [Open an issue](https://github.com/modiprabal/vscode-image-cropper/issues) or submit a pull request.

## License

Released under the [MIT License](LICENSE).
