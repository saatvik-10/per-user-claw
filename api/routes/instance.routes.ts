import { Hono } from "hono";
import {
  auditLog,
  create,
  installPackage,
  message,
  remove,
  simulateAction,
  status,
} from "../controllers/instance.controller";

export const instanceRoutes = new Hono();

instanceRoutes.post("/", create);
instanceRoutes.get("/:id", status);
instanceRoutes.post("/:id/message", message);
instanceRoutes.post("/:id/actions/simulate", simulateAction);
instanceRoutes.post("/:id/actions/install", installPackage);
instanceRoutes.get("/:id/audit", auditLog);
instanceRoutes.delete("/:id", remove);
