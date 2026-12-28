export interface CliConfig {
  instanceId?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export function getConfigPath(): string {
  if (Bun.env.AGENTROPIC_CONFIG_PATH) {
    return Bun.env.AGENTROPIC_CONFIG_PATH;
  }
  const home = Bun.env.HOME || Bun.env.USERPROFILE || ".";
  return `${home}/.agentropic/config.json`;
}

export async function readConfig(): Promise<CliConfig> {
  const file = Bun.file(getConfigPath());
  if (!(await file.exists())) return {};
  try {
    const raw: unknown = await file.json();
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return {};
    }
    return raw as CliConfig;
  } catch {
    return {};
  }
}

export async function writeConfig(config: CliConfig): Promise<void> {
  await Bun.write(getConfigPath(), `${JSON.stringify(config, null, 2)}\n`);
}

export async function clearInstanceId(): Promise<void> {
  const config = await readConfig();
  const { instanceId: _removed, ...rest } = config;
  await writeConfig(rest);
}
