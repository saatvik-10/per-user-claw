import { Template, defaultBuildLogger } from "e2b";
import { template } from "./template";

await Template.build(template, {
  alias: process.env.E2B_TEMPLATE_ID ?? "agentropic-openclaw-node24",
  cpuCount: 2,
  memoryMB: 4096,
  onBuildLogs: defaultBuildLogger(),
});
