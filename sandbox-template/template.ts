import { Template, waitForPort } from "e2b";

export const template = Template()
  .fromImage("node:24.24.0-bookworm-slim")
  .runCmd("npm install --global openclaw@latest")
  .copy("./sandbox-template/startup.sh", "/usr/local/bin/openclaw-startup.sh")
  .copy(
    "./sandbox-template/network-policy.sh",
    "/usr/local/bin/network-policy-probe.sh",
  )
  .runCmd(
    "chmod 0755 /usr/local/bin/openclaw-startup.sh /usr/local/bin/network-policy-probe.sh",
  )
  .setStartCmd("/usr/local/bin/openclaw-startup.sh", waitForPort(18789));
