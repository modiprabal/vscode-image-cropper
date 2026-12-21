# Changelog

## 0.1.1

- **Pixel-perfect 1:1 cropping**: Snaps crop coordinates to integer pixels with smoothing disabled when exporting at 1:1 (Native Crop or exact pixel match) to eliminate sub-pixel interpolation blur.
- **Multi-step progressive downscaling**: Uses mipmap-style 2x halving passes before the final high-quality resample for sharper edges and cleaner text when downscaling high-resolution images to preset sizes.
- **White alpha matte for JPEG export**: Transparent PNG/WebP regions now composite cleanly onto white instead of black when exported as JPEG.
- **Upscale indicator**: Output metrics now display a `(1:1)` indicator for lossless native crops and an amber upscale warning (`↑ N.N×`) whenever a crop is smaller than the selected Exact Preset size.

## 0.1.0

- Initial public release of **Quick Image Cropper**.
- Visual in-editor cropper with drag/resize handles, zoom/pan, rule-of-thirds grid, 90-degree rotation, horizontal flip, and orientation swap.
- Universal + AI-friendly default presets (`1:1`, `16:9`, `4:3`, `4:5`, `2:3`, `3:2`, `9:16`, plus `Free`), customizable via `quickImageCropper.presets`.
- Exact Preset and Native Crop export modes with PNG, JPEG, and WebP output.
- Right-click context menu, **Copy** button, and `Cmd/Ctrl + C` shortcut to copy the cropped image directly to the clipboard as PNG.
- Save as New and format-safe Overwrite Existing with Remote/WSL URI support.
