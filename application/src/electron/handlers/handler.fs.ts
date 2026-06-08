import { dialog, ipcMain, shell } from 'electron';
import { __dirname } from '@/electron/manager/manager.paths.js';
import { isAbsolute, relative, resolve } from 'path';
import * as fs from 'fs';
import { sendIPCMessage } from '@/electron/main.js';
import * as fsAsync from 'fs/promises';
import { extraction } from 'ogi-addon';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAppRelativePath(pathInput: string): boolean {
  return pathInput.startsWith('./') || pathInput.startsWith('.\\');
}

function isPathInsideDirectory(pathInput: string, directory: string): boolean {
  const relativePath = relative(resolve(directory), resolve(pathInput));
  return (
    relativePath === '' ||
    (!relativePath.startsWith('..') && !isAbsolute(relativePath))
  );
}

function resolveFsPath(pathInput: unknown): string {
  if (typeof pathInput !== 'string') {
    throw new Error('Filesystem path must be a string');
  }

  if (!isAppRelativePath(pathInput)) {
    return pathInput;
  }

  const resolvedPath = resolve(__dirname, pathInput);
  if (!isPathInsideDirectory(resolvedPath, __dirname)) {
    throw new Error('App-relative filesystem path escapes app directory');
  }
  return resolvedPath;
}

export default function handler() {
  ipcMain.on('fs:read', (event, arg) => {
    try {
      arg = resolveFsPath(arg);
    } catch (err) {
      event.returnValue = err;
      return;
    }
    fs.readFile(arg, 'utf-8', (err, data) => {
      if (err) {
        event.returnValue = err;
        console.error(err);
        return;
      }
      event.returnValue = data;
    });
  });

  ipcMain.on('fs:exists', (event, arg) => {
    try {
      arg = resolveFsPath(arg);
    } catch {
      event.returnValue = false;
      return;
    }
    fs.access(arg, (err) => {
      if (err) {
        event.returnValue = false;
        return;
      }
      event.returnValue = true;
    });
  });
  ipcMain.on('fs:write', (event, arg) => {
    try {
      arg.path = resolveFsPath(arg.path);
    } catch (err) {
      event.returnValue = err;
      return;
    }
    fs.writeFile(arg.path, arg.data, (err) => {
      if (err) {
        event.returnValue = err;
        console.error(err);
        return;
      }
      event.returnValue = 'success';
    });
  });
  ipcMain.on('fs:mkdir', (event, arg) => {
    try {
      arg = resolveFsPath(arg);
    } catch (err) {
      event.returnValue = err;
      return;
    }
    fs.mkdir(arg, { recursive: true }, (err) => {
      if (err) {
        event.returnValue = err;
        console.error(err);
        return;
      }
      event.returnValue = 'success';
    });
  });
  ipcMain.on('fs:show-file-loc', (event, path) => {
    try {
      path = resolveFsPath(path);
    } catch {
      event.returnValue = false;
      return;
    }

    if (!fs.existsSync(path)) {
      event.returnValue = false;
      return;
    }
    shell.showItemInFolder(path);
    event.returnValue = true;
  });
  ipcMain.handle('fs:dialog:show-open-dialog', async (_, options) => {
    const result = await dialog.showOpenDialog(options);
    return result.filePaths;
  });
  ipcMain.handle('fs:dialog:show-save-dialog', async (_, options) => {
    const result = await dialog.showSaveDialog(options);
    return result.filePath;
  });

  ipcMain.handle('fs:get-files-in-dir', async (_, arg) => {
    arg = resolveFsPath(arg);
    const files = fs.readdirSync(arg);
    return files;
  });

  ipcMain.handle('fs:delete', async (_, arg) => {
    try {
      arg = resolveFsPath(arg);
      await fsAsync.rm(arg, { recursive: true, force: true });
      return 'success';
    } catch (err) {
      return err;
    }
  });
  ipcMain.handle('fs:delete-file', async (_, arg) => {
    try {
      arg = resolveFsPath(arg);
      const stat = await fsAsync.lstat(arg);
      if (!stat.isFile()) {
        throw new Error(`Refusing to delete non-file path: ${arg}`);
      }
      await fsAsync.unlink(arg);
      return 'success';
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        return 'success';
      }
      return err;
    }
  });
  ipcMain.handle(
    'fs:move',
    async (_, arg: { source: string; destination: string }) => {
      try {
        const source = resolveFsPath(arg.source);
        const destination = resolveFsPath(arg.destination);
        await fsAsync.rename(source, destination);
        return 'success';
      } catch (err) {
        console.error(err);
        return err;
      }
    }
  );
  ipcMain.on('fs:delete:sync', async (event, arg) => {
    try {
      arg = resolveFsPath(arg);
      await fsAsync.rm(arg, { recursive: true, force: true });
      event.returnValue = 'success';
    } catch (err) {
      console.error(err);
      event.returnValue = err;
    }
  });
  ipcMain.handle('fs:extract-rar', async (_, arg) => {
    const rarFilePath = resolveFsPath(arg.rarFilePath);
    const outputDir = resolveFsPath(arg.outputDir);
    const { downloadId } = arg;

    if (!fs.existsSync(rarFilePath)) {
      throw new Error('RAR file does not exist');
    }

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    console.log('Extracting RAR file: ', rarFilePath);
    console.log('Output directory: ', outputDir);

    // Send initial log to frontend if downloadId is provided
    if (downloadId) {
      sendIPCMessage('setup:log', {
        id: downloadId,
        log: ['Starting RAR extraction...'],
      });
    }
    if (downloadId) {
      sendIPCMessage('setup:log', {
        id: downloadId,
        log: ['Using ogi-addon extraction helper...'],
      });
    }

    try {
      await extraction(rarFilePath, outputDir);
      if (downloadId) {
        sendIPCMessage('setup:log', {
          id: downloadId,
          log: ['RAR extraction completed successfully'],
        });
      }
    } catch (error) {
      console.error(error);
      if (downloadId) {
        const message =
          error instanceof Error ? error.message : 'Unknown extraction error';
        sendIPCMessage('setup:log', {
          id: downloadId,
          log: [`RAR extraction failed: ${message}`],
        });
      }
      throw error;
    }

    return outputDir;
  });

  ipcMain.on('fs:stat', async (event, arg: { path: string }) => {
    try {
      let stat = fs.statSync(resolveFsPath(arg.path));
      event.returnValue = {
        isDirectory: stat.isDirectory(),
        isFile: stat.isFile(),
        isSymbolicLink: stat.isSymbolicLink(),
        isBlockDevice: stat.isBlockDevice(),
        isCharacterDevice: stat.isCharacterDevice(),
        isFIFO: stat.isFIFO(),
        isSocket: stat.isSocket(),
      };
    } catch (err) {
      event.returnValue = err;
    }
  });

  ipcMain.handle(
    'fs:extract-zip',
    async (
      _,
      arg: { zipFilePath: string; outputDir: string; downloadId?: string }
    ) => {
      try {
        const zipFilePath = resolveFsPath(arg.zipFilePath);
        const outputDir = resolveFsPath(arg.outputDir);
        const { downloadId } = arg;

        if (!fs.existsSync(zipFilePath)) {
          throw new Error('ZIP file does not exist');
        }

        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }

        console.log('Extracting ZIP file: ', zipFilePath);
        console.log('Output directory: ', outputDir);

        // Send initial log to frontend if downloadId is provided
        if (downloadId) {
          sendIPCMessage('setup:log', {
            id: downloadId,
            log: ['Starting ZIP extraction...'],
          });
        }

        if (downloadId) {
          sendIPCMessage('setup:log', {
            id: downloadId,
            log: ['Using ogi-addon extraction helper...'],
          });
        }

        await extraction(zipFilePath, outputDir);
        if (downloadId) {
          sendIPCMessage('setup:log', {
            id: downloadId,
            log: ['ZIP extraction completed successfully'],
          });
        }

        return outputDir;
      } catch (error) {
        console.error(error);
        if (arg.downloadId) {
          sendIPCMessage('setup:log', {
            id: arg.downloadId,
            log: [`ZIP extraction failed: ${getErrorMessage(error)}`],
          });
        }
        throw error;
      }
    }
  );
}
