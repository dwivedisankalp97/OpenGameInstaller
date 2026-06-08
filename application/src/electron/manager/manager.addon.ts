import { access, readFile, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import { sendNotification } from '@/electron/main.js';
import {
  Addon as ExecutorAddon,
  AddonFileConfigurationSchema,
} from '@ogi-sdk/executor';
import type { AddonConnection } from '@ogi-sdk/addon-server';
import { addonServer, port } from '@/electron/server/addon-server.js';

export class Addon extends ExecutorAddon {
  /** Paths of addons currently started by the host (for shutdown / restart). */
  static readonly running = new Map<string, Addon>();

  private stopping = false;

  private static stripAnsi(input: string): string {
    return input.replace(/\x1b\[[0-9;]*m/g, '');
  }

  private get installationLogPath(): string {
    return join(this.config.path, 'installation.log');
  }

  private get runCrashLogPath(): string {
    return join(this.config.path, 'run-crash.log');
  }

  private get nodeModulesPath(): string {
    return join(this.config.path, 'node_modules');
  }

  private setupScriptsInstallDependencies(): boolean {
    const scripts = this.config.scripts;
    if (!scripts) return false;

    return [scripts.preSetup, scripts.setup, scripts.postSetup].some(
      (script) =>
        script !== undefined &&
        /\bbun\s+(?:install|i)\b|\bnpm\s+(?:install|i)\b/i.test(script)
    );
  }

  private async fileExists(path: string): Promise<boolean> {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  async hasExistingInstall(): Promise<boolean> {
    return this.fileExists(this.installationLogPath);
  }

  private async removeCrashLog(): Promise<void> {
    await rm(this.runCrashLogPath, { force: true });
  }

  private async cleanDependencyInstall(): Promise<void> {
    if (!this.setupScriptsInstallDependencies()) return;

    console.log(
      `Cleaning dependency install artifacts for ${this.config.name}`
    );
    await rm(this.nodeModulesPath, { recursive: true, force: true });
  }

  async needsSetupRepair(): Promise<boolean> {
    if (!(await this.fileExists(this.installationLogPath))) {
      return true;
    }

    if (
      this.setupScriptsInstallDependencies() &&
      !(await this.fileExists(this.nodeModulesPath))
    ) {
      return true;
    }

    if (!(await this.fileExists(this.runCrashLogPath))) {
      return false;
    }

    const crashLog = await readFile(this.runCrashLogPath, 'utf-8');
    return /Cannot find module|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND/i.test(
      crashLog
    );
  }

  static async load(addonPath: string): Promise<Addon | null> {
    const addonName =
      addonPath.replace(/\/$/, '').split(/[/\\]/).pop() ?? 'unknown-addon';

    let addonConfig: string;
    try {
      addonConfig = await readFile(join(addonPath, 'addon.json'), 'utf-8');
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        sendNotification({
          type: 'error',
          message: `Addon configuration not found for ${addonName}`,
          id: Math.random().toString(36).substring(7),
        });
      } else {
        sendNotification({
          type: 'error',
          message: `Error reading addon configuration for ${addonName}: ${err.message}`,
          id: Math.random().toString(36).substring(7),
        });
      }
      return null;
    }

    let addonJSON: unknown;
    try {
      addonJSON = JSON.parse(addonConfig);
    } catch (err: any) {
      sendNotification({
        type: 'error',
        message: `Failed to parse addon configuration JSON for ${addonName}: ${err.message}`,
        id: Math.random().toString(36).substring(7),
      });
      return null;
    }

    try {
      const parsed = AddonFileConfigurationSchema.parse(addonJSON);
      return new Addon({
        port,
        secret: addonServer.getSecret(),
        path: addonPath,
        name: addonName,
        scripts: parsed.scripts,
      });
    } catch (err: any) {
      sendNotification({
        type: 'error',
        message: `Addon configuration validation failed for ${addonName}: ${err.message}`,
        id: Math.random().toString(36).substring(7),
      });
      return null;
    }
  }

  override stop(): void {
    this.stopping = true;
    super.stop();
    Addon.running.delete(this.config.path);
  }

  async install(
    options: { cleanDependencies?: boolean; notifyOnFailure?: boolean } = {}
  ): Promise<boolean> {
    sendNotification({
      type: 'info',
      message: 'Setting up ' + this.config.name,
      id: Math.random().toString(36).substring(7),
    });

    try {
      if (options.cleanDependencies) {
        await this.cleanDependencyInstall();
      }

      const setupLogs = await this.setup.collectSetupLog();
      await writeFile(this.installationLogPath, Addon.stripAnsi(setupLogs));
      await this.removeCrashLog();
      return true;
    } catch (err) {
      console.error(
        `Error running setup scripts for ${this.config.name}:`,
        err
      );
      if (options.notifyOnFailure ?? true) {
        sendNotification({
          type: 'error',
          message: 'Error running setup scripts for ' + this.config.name,
          id: Math.random().toString(36).substring(7),
        });
      }
      return false;
    }
  }

  async ensureInstalled(
    options: { notifyOnFailure?: boolean } = {}
  ): Promise<boolean> {
    const needsSetupRepair = await this.needsSetupRepair();
    if (!needsSetupRepair) {
      return true;
    }

    const cleanDependencies = await this.fileExists(this.installationLogPath);
    if (cleanDependencies) {
      sendNotification({
        type: 'info',
        message: `Repairing setup for ${this.config.name}`,
        id: Math.random().toString(36).substring(7),
      });
    }

    return this.install({
      cleanDependencies,
      notifyOnFailure: options.notifyOnFailure,
    });
  }

  async startRegistered(
    addonLink: string
  ): Promise<AddonConnection | undefined> {
    const addonName = this.config.name;
    const addonPath = this.config.path;

    try {
      this.stopping = false;
      this.start();

      const child = this.getChildProcess();
      if (!child) {
        return;
      }
      Addon.running.set(addonPath, this);

      let childOutput = '';
      const appendChildOutput = (data: Buffer) => {
        childOutput += data.toString();
        if (childOutput.length > 20_000) {
          childOutput = childOutput.slice(-20_000);
        }
      };
      child.stdout?.on('data', appendChildOutput);
      child.stderr?.on('data', appendChildOutput);

      child.once('error', async (err) => {
        if (this.stopping) return;

        console.error(`Addon ${addonName} failed to start:`, err);
        await writeFile(
          join(addonPath, 'run-crash.log'),
          Addon.stripAnsi(
            err instanceof Error ? err.stack || err.message : String(err)
          )
        );
        sendNotification({
          type: 'error',
          message: `Addon ${addonName} failed to start`,
          id: Math.random().toString(36).substring(7),
        });
      });

      child.once('exit', async (code, signal) => {
        Addon.running.delete(addonPath);
        if (this.stopping || code === 0) return;

        const message = `Addon ${addonName} exited with code ${code ?? 'unknown'}${
          signal ? ` and signal ${signal}` : ''
        }`;
        console.error(message);
        await writeFile(
          this.runCrashLogPath,
          Addon.stripAnsi(
            childOutput.length > 0 ? `${message}\n\n${childOutput}` : message
          )
        );
        sendNotification({
          type: 'error',
          message,
          id: Math.random().toString(36).substring(7),
        });
      });

      let attempts = 0;
      const success = await new Promise<boolean>((resolve) => {
        const interval = setInterval(() => {
          if (attempts > 10) {
            clearInterval(interval);
            console.error(
              'Addon ' +
                addonName +
                ' not found in clients. Cannot attach path nor link.'
            );
            resolve(false);
            return;
          }

          if (addonServer.getClient(addonName)) {
            clearInterval(interval);
            resolve(true);
            return;
          }
          attempts++;
        }, 500);
      });

      if (!success) {
        await writeFile(
          this.runCrashLogPath,
          Addon.stripAnsi(
            childOutput.length > 0
              ? `Addon ${addonName} did not connect after starting\n\n${childOutput}`
              : `Addon ${addonName} did not connect after starting`
          )
        );
        sendNotification({
          type: 'error',
          message: `Addon ${addonName} did not connect after starting`,
          id: Math.random().toString(36).substring(7),
        });
        return;
      }

      const client = addonServer.getClient(addonName);
      if (client) {
        client.filePath = addonPath;
        client.addonLink = addonLink;
        console.log(
          'Registered addon identifier path for ' +
            addonName +
            ' to ' +
            addonPath +
            ' with link ' +
            addonLink
        );
      }
      return client;
    } catch (e) {
      console.error(e);

      const errorMessage = e instanceof Error ? e.message : String(e);
      await writeFile(
        join(addonPath, 'run-crash.log'),
        Addon.stripAnsi(errorMessage)
      );

      sendNotification({
        type: 'error',
        message:
          'Error running run script for ' + addonPath.split(/[/\\]/).pop(),
        id: Math.random().toString(36).substring(7),
      });
      return;
    }
  }
}
