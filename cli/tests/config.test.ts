import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  clearInstanceId,
  getConfigPath,
  readConfig,
  writeConfig,
} from "../lib/config";

const originalConfigPath = Bun.env.AGENTROPIC_CONFIG_PATH;
let testDir = "";

beforeEach(() => {
  testDir = `/tmp/agentropic-cli-test-${crypto.randomUUID()}`;
  Bun.env.AGENTROPIC_CONFIG_PATH = `${testDir}/nested/.agentropic/config.json`;
});

afterEach(async () => {
  if (originalConfigPath === undefined) {
    delete Bun.env.AGENTROPIC_CONFIG_PATH;
  } else {
    Bun.env.AGENTROPIC_CONFIG_PATH = originalConfigPath;
  }
  if (testDir) {
    const proc = Bun.spawn(["rm", "-rf", testDir]);
    await proc.exited;
  }
});

describe("config", () => {
  test("getConfigPath uses AGENTROPIC_CONFIG_PATH when set", () => {
    expect(getConfigPath()).toBe(`${testDir}/nested/.agentropic/config.json`);
  });

  test("getConfigPath defaults to ~/.agentropic/config.json", () => {
    delete Bun.env.AGENTROPIC_CONFIG_PATH;
    const home = Bun.env.HOME || ".";
    expect(getConfigPath()).toBe(`${home}/.agentropic/config.json`);
  });

  test("readConfig returns an empty object when the file does not exist", async () => {
    expect(await readConfig()).toEqual({});
  });

  test("writeConfig creates missing directories and writes JSON to disk", async () => {
    const config = {
      instanceId: "11111111-1111-1111-1111-111111111111",
      createdAt: "2026-12-28T12:00:00.000Z",
    };

    await writeConfig(config);

    expect(await Bun.file(getConfigPath()).exists()).toBe(true);
    const raw = JSON.parse(await Bun.file(getConfigPath()).text());
    expect(raw).toEqual(config);
    expect(await readConfig()).toEqual(config);
  });

  test("readConfig returns an empty object for malformed JSON", async () => {
    await Bun.write(getConfigPath(), "{ this is not valid json");
    expect(await readConfig()).toEqual({});
  });

  test("readConfig returns an empty object for non-object JSON", async () => {
    await Bun.write(getConfigPath(), JSON.stringify(["not", "an", "object"]));
    expect(await readConfig()).toEqual({});
  });

  test("clearInstanceId removes instanceId from the config file", async () => {
    await writeConfig({
      instanceId: "22222222-2222-2222-2222-222222222222",
      createdAt: "2026-12-28T12:00:00.000Z",
    });

    await clearInstanceId();

    const saved = JSON.parse(await Bun.file(getConfigPath()).text());
    expect(saved.instanceId).toBeUndefined();
    expect("instanceId" in saved).toBe(false);
    expect((await readConfig()).instanceId).toBeUndefined();
  });

  test("clearInstanceId is safe to call when no config file exists", async () => {
    await clearInstanceId();
    expect(await readConfig()).toEqual({});
  });
});
