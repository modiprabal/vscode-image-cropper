# Quick Image Cropper

Fast, zero-dependency, 100% offline visual image cropper right inside VS Code.

## Features

- **One-click access**: Right-click any image in the Explorer (`Crop Image`), click the crop icon in an image editor tab, or use **Open With... -> Quick Image Cropper**.
- **Universal + AI-friendly aspect ratio presets** (fully customizable in `settings.json` under `quickImageCropper.presets`):
  - `1:1 Square` (`1024 x 1024`)
  - `16:9 Widescreen` (`1920 x 1080`)
  - `4:3 Standard` (`1280 x 960`)
  - `4:5 Portrait` (`1080 x 1350`)
  - `2:3 Portrait` (`832 x 1248`)
  - `3:2 Landscape` (`1248 x 832`)
  - `9:16 Vertical` (`1080 x 1920`)
  - `Free` (unlocked aspect ratio)
- **Visual framing tools**: Drag/resize crop box, scroll to zoom, Space + drag to pan, rule-of-thirds overlay, 90-degree rotate, horizontal flip, orientation swap (`Swap W/H`), `Max Fit`, and `Auto-Match` closest preset.
- **Flexible export modes**:
  - **Exact Preset**: Resizes the cropped region to the preset's exact pixel dimensions.
  - **Native Crop**: Keeps the cropped source pixel resolution at the locked aspect ratio.
- **Format & quality control**: Export as PNG (lossless), JPEG, or WebP with adjustable quality, or match the original file format.
- **Copy or save**: Right-click anywhere on the image (or press `Cmd/Ctrl + C` / click **Copy**) to copy the cropped selection directly to your clipboard as a PNG, **Save as New** (with auto-suggested filename and collision protection), or **Overwrite Existing** (with optional confirmation, always preserving the original file format).
- **Works everywhere**: Local workspaces, Remote-SSH, WSL, and Codespaces.

## Keyboard Shortcuts

- `Cmd/Ctrl + C` (or Right-click -> **Copy Cropped Image**): Copy cropped image to clipboard
- `Cmd/Ctrl + S`: Save as New
- `Space + Drag`: Pan viewport
- `Mouse Wheel` / `+` / `-`: Zoom in and out
- `0`: Fit image to view
- `G`: Toggle rule-of-thirds grid
- `F`: Swap preset width and height
- `R`: Reset crop, rotation, flip, and zoom

## Customizing Presets

Add your own presets (for example, Draw Things or ComfyUI resolutions) in VS Code `settings.json`:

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

- **Open & Crop**: PNG, JPEG (`.jpg`, `.jpeg`), WebP, BMP, GIF, AVIF
- **Export / Save as New**: PNG, JPEG, WebP
- **Overwrite Existing**: PNG, JPEG, WebP (other formats use Save as New to avoid format mismatch)

## License

MIT
