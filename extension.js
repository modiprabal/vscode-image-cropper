const vscode = require("vscode");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const { execFile } = require("child_process");

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".bmp",
  ".gif",
  ".avif",
]);

const MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

const EXT_BY_MIME = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

const WRITABLE_MIMES = new Set(Object.keys(EXT_BY_MIME));

function getFileName(uri) {
  return path.posix.basename(uri.path) || path.basename(uri.fsPath);
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || "image/png";
}

function getNonce() {
  return crypto.randomBytes(16).toString("hex");
}

function execFileAsync(cmd, args, stdinBuffer) {
  return new Promise((resolve, reject) => {
    const child = execFile(cmd, args, (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
    if (stdinBuffer && child.stdin) {
      child.stdin.on("error", () => {});
      child.stdin.end(stdinBuffer);
    }
  });
}

async function copyPngBufferToClipboard(buffer) {
  const tempPath = path.join(
    os.tmpdir(),
    `quick-image-cropper-${crypto.randomBytes(8).toString("hex")}.png`
  );
  await fs.promises.writeFile(tempPath, buffer);
  try {
    if (process.platform === "darwin") {
      const script = `set the clipboard to (read (POSIX file "${tempPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}") as «class PNGf»)`;
      await execFileAsync("osascript", ["-e", script]);
      return;
    }
    if (process.platform === "win32") {
      const escaped = tempPath.replace(/'/g, "''");
      const psScript = `Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; $img = [System.Drawing.Image]::FromFile('${escaped}'); try { [System.Windows.Forms.Clipboard]::SetImage($img) } finally { $img.Dispose() }`;
      await execFileAsync("powershell", ["-NoProfile", "-STA", "-Command", psScript]);
      return;
    }
    try {
      await execFileAsync("xclip", ["-selection", "clipboard", "-t", "image/png", "-i", tempPath]);
    } catch {
      await execFileAsync("wl-copy", ["--type", "image/png"], buffer);
    }
  } finally {
    await fs.promises.unlink(tempPath).catch(() => {});
  }
}

function getConfig() {
  const cfg = vscode.workspace.getConfiguration("quickImageCropper");
  return {
    presets: cfg.get("presets", []),
    defaultExportMode: cfg.get("defaultExportMode", "exact"),
    confirmOverwrite: cfg.get("confirmOverwrite", true),
  };
}

function sanitizeFileName(rawName, fallbackName) {
  const base = path.basename((rawName || "").trim()).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
  return base || fallbackName;
}

async function fileExists(uri) {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

async function findUniqueUri(dirUri, fileName) {
  const ext = path.extname(fileName);
  const stem = ext ? fileName.slice(0, -ext.length) : fileName;
  let candidate = vscode.Uri.joinPath(dirUri, fileName);
  let counter = 2;
  while (await fileExists(candidate)) {
    candidate = vscode.Uri.joinPath(dirUri, `${stem}_${counter}${ext}`);
    counter += 1;
  }
  return candidate;
}

function buildWebviewHtml(webview, extensionUri) {
  const mediaRoot = vscode.Uri.joinPath(extensionUri, "media");
  const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, "cropper.css"));
  const jsUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, "cropper.js"));
  const htmlPath = path.join(extensionUri.fsPath, "media", "cropper.html");
  const nonce = getNonce();

  let html = fs.readFileSync(htmlPath, "utf8");
  html = html
    .replace(/\{\{cspSource\}\}/g, webview.cspSource)
    .replace(/\{\{nonce\}\}/g, nonce)
    .replace(/\{\{cssUri\}\}/g, cssUri.toString())
    .replace(/\{\{jsUri\}\}/g, jsUri.toString());
  return html;
}

async function loadImagePayload(uri) {
  const bytes = await vscode.workspace.fs.readFile(uri);
  const fileName = getFileName(uri);
  const mimeType = getMimeType(fileName);
  const base64 = Buffer.from(bytes).toString("base64");
  const ext = path.extname(fileName);
  const stem = ext ? fileName.slice(0, -ext.length) : fileName;
  const config = getConfig();

  return {
    type: "init",
    dataUrl: `data:${mimeType};base64,${base64}`,
    fileName,
    stem,
    ext: ext.toLowerCase(),
    mimeType,
    fileSizeBytes: bytes.byteLength,
    presets: config.presets,
    defaultExportMode: config.defaultExportMode,
  };
}

function attachCropperWebview(webview, extensionUri, imageUri, options = {}) {
  webview.options = {
    enableScripts: true,
    localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
  };
  webview.html = buildWebviewHtml(webview, extensionUri);

  let currentUri = imageUri;

  const sendImage = async () => {
    try {
      const payload = await loadImagePayload(currentUri);
      await webview.postMessage(payload);
    } catch (err) {
      vscode.window.showErrorMessage(
        `Failed to load image: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const messageDisposable = webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") {
      return;
    }

    if (msg.type === "ready" || msg.type === "reload") {
      await sendImage();
      return;
    }

    if (msg.type === "copyImage") {
      const { base64, width, height } = msg;
      if (typeof base64 !== "string" || !base64.length) {
        await webview.postMessage({
          type: "copyResult",
          ok: false,
          message: "No image data received to copy.",
        });
        return;
      }
      try {
        const buffer = Buffer.from(base64, "base64");
        await copyPngBufferToClipboard(buffer);
        const dims = width && height ? `${width} × ${height} ` : "";
        await webview.postMessage({
          type: "copyResult",
          ok: true,
          message: `Copied ${dims}PNG to clipboard`,
        });
      } catch (err) {
        const errText = err instanceof Error ? err.message : String(err);
        await webview.postMessage({
          type: "copyResult",
          ok: false,
          message: `Copy failed: ${errText}`,
        });
      }
      return;
    }

    if (msg.type === "save") {
      const { mode, base64, mimeType, fileName } = msg;
      if (typeof base64 !== "string" || !base64.length) {
        await webview.postMessage({
          type: "saveResult",
          ok: false,
          message: "No image data received from cropper.",
        });
        return;
      }

      const buffer = Buffer.from(base64, "base64");
      const dirUri = vscode.Uri.joinPath(currentUri, "..");
      const origName = getFileName(currentUri);
      const origMime = getMimeType(origName);

      try {
        if (mode === "overwrite") {
          if (!WRITABLE_MIMES.has(origMime)) {
            const msgText = `Overwrite is not supported for ${path.extname(origName).toUpperCase() || "this"} format. Use Save as New instead.`;
            await webview.postMessage({
              type: "saveResult",
              ok: false,
              message: msgText,
            });
            vscode.window.showWarningMessage(msgText);
            return;
          }

          if (mimeType && mimeType !== origMime) {
            const msgText = `Format mismatch: cannot overwrite ${origName} with ${mimeType} data.`;
            await webview.postMessage({
              type: "saveResult",
              ok: false,
              message: msgText,
            });
            vscode.window.showWarningMessage(msgText);
            return;
          }

          const { confirmOverwrite } = getConfig();
          if (confirmOverwrite) {
            const choice = await vscode.window.showWarningMessage(
              `Overwrite "${origName}" with the cropped image?`,
              { modal: true },
              "Overwrite"
            );
            if (choice !== "Overwrite") {
              await webview.postMessage({
                type: "saveResult",
                ok: false,
                cancelled: true,
                message: "Overwrite cancelled.",
              });
              return;
            }
          }

          await vscode.workspace.fs.writeFile(currentUri, buffer);
          await webview.postMessage({
            type: "saveResult",
            ok: true,
            mode: "overwrite",
            fileName: origName,
            message: `Overwrote ${origName}`,
          });
          vscode.window.showInformationMessage(`Overwrote ${origName}`);
          await sendImage();
          return;
        }

        // mode === "new"
        const targetExt = EXT_BY_MIME[mimeType] || path.extname(origName) || ".png";
        const fallback = `${path.basename(origName, path.extname(origName))}_cropped${targetExt}`;
        let cleanName = sanitizeFileName(fileName, fallback);
        if (!path.extname(cleanName)) {
          cleanName += targetExt;
        }

        let targetUri = vscode.Uri.joinPath(dirUri, cleanName);
        if (await fileExists(targetUri)) {
          targetUri = await findUniqueUri(dirUri, cleanName);
        }

        await vscode.workspace.fs.writeFile(targetUri, buffer);
        const savedName = getFileName(targetUri);

        await webview.postMessage({
          type: "saveResult",
          ok: true,
          mode: "new",
          fileName: savedName,
          message: `Saved ${savedName}`,
        });

        const action = await vscode.window.showInformationMessage(
          `Saved cropped image: ${savedName}`,
          "Open Image",
          "Crop New File"
        );
        if (action === "Open Image") {
          await vscode.commands.executeCommand("vscode.open", targetUri);
        } else if (action === "Crop New File") {
          if (options.isCustomEditor) {
            await vscode.commands.executeCommand(
              "vscode.openWith",
              targetUri,
              "quickImageCropper.editor"
            );
          } else {
            const prevUri = currentUri;
            currentUri = targetUri;
            if (typeof options.onUriChanged === "function") {
              options.onUriChanged(prevUri, targetUri);
            }
            await sendImage();
          }
        }
      } catch (err) {
        const errText = err instanceof Error ? err.message : String(err);
        await webview.postMessage({
          type: "saveResult",
          ok: false,
          message: `Save failed: ${errText}`,
        });
        vscode.window.showErrorMessage(`Failed to save cropped image: ${errText}`);
      }
    }
  });

  const configDisposable = vscode.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration("quickImageCropper")) {
      const config = getConfig();
      webview.postMessage({
        type: "configUpdated",
        presets: config.presets,
        defaultExportMode: config.defaultExportMode,
      });
    }
  });

  return vscode.Disposable.from(messageDisposable, configDisposable);
}

class CropperCustomEditorProvider {
  constructor(context) {
    this.context = context;
  }

  openCustomDocument(uri) {
    return { uri, dispose: () => {} };
  }

  resolveCustomEditor(document, webviewPanel) {
    const sub = attachCropperWebview(
      webviewPanel.webview,
      this.context.extensionUri,
      document.uri,
      { isCustomEditor: true }
    );
    webviewPanel.onDidDispose(() => sub.dispose());
  }
}

async function resolveTargetUri(uriArg) {
  if (uriArg instanceof vscode.Uri) {
    return uriArg;
  }

  const activeTab = vscode.window.tabGroups.activeTabGroup?.activeTab;
  const tabInput = activeTab?.input;
  if (tabInput && tabInput.uri instanceof vscode.Uri) {
    const ext = path.extname(getFileName(tabInput.uri)).toLowerCase();
    if (IMAGE_EXTENSIONS.has(ext)) {
      return tabInput.uri;
    }
  }

  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: "Open in Quick Image Cropper",
    filters: {
      Images: ["png", "jpg", "jpeg", "webp", "bmp", "gif", "avif"],
    },
  });
  return picked && picked.length > 0 ? picked[0] : undefined;
}

function activate(context) {
  const openPanels = new Map();

  const cropCommand = vscode.commands.registerCommand(
    "quickImageCropper.cropImage",
    async (uriArg) => {
      const targetUri = await resolveTargetUri(uriArg);
      if (!targetUri) {
        return;
      }

      let currentKey = targetUri.toString();
      const existing = openPanels.get(currentKey);
      if (existing) {
        existing.reveal(vscode.ViewColumn.Active);
        return;
      }

      const panel = vscode.window.createWebviewPanel(
        "quickImageCropper.panel",
        `Crop: ${getFileName(targetUri)}`,
        vscode.ViewColumn.Active,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "media")],
        }
      );

      openPanels.set(currentKey, panel);
      const sub = attachCropperWebview(panel.webview, context.extensionUri, targetUri, {
        onUriChanged: (prevUri, nextUri) => {
          const prevKey = prevUri.toString();
          const nextKey = nextUri.toString();
          if (openPanels.get(prevKey) === panel) {
            openPanels.delete(prevKey);
          }
          currentKey = nextKey;
          openPanels.set(nextKey, panel);
          panel.title = `Crop: ${getFileName(nextUri)}`;
        },
      });
      panel.onDidDispose(() => {
        sub.dispose();
        if (openPanels.get(currentKey) === panel) {
          openPanels.delete(currentKey);
        }
      });
    }
  );

  const customEditor = vscode.window.registerCustomEditorProvider(
    "quickImageCropper.editor",
    new CropperCustomEditorProvider(context),
    {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    }
  );

  context.subscriptions.push(cropCommand, customEditor);
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
};
