import { Template } from "e2b";

export const template = Template()
  .fromImage("node:24.24.0-bookworm-slim")
  .setUser("root")
  .runCmd(
    "npm install --global --allow-scripts=openclaw,esbuild,protobufjs openclaw@latest",
  )
  .copy("./startup.sh", "/usr/local/bin/openclaw-startup.sh")
  .copy("./network-policy.sh", "/usr/local/bin/network-policy-probe.sh")
  .runCmd(
    "chmod 0755 /usr/local/bin/openclaw-startup.sh /usr/local/bin/network-policy-probe.sh && chmod -R go-w /usr/local/lib/node_modules",
  )
  .setUser("user");
