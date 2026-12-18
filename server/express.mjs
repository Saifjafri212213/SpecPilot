import express from "express";
import { api } from "./api.ts";
import { BODY_LIMIT } from "../lib/http.ts";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY" });
    next();
  });
  app.use("/api", express.raw({ type: "application/json", limit: BODY_LIMIT }), async (req, res) => {
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      const url = new URL(req.originalUrl, `${req.protocol}://${req.get("host")}`);
      const payload = ["GET", "HEAD"].includes(req.method) ? undefined : (Buffer.isBuffer(req.body) ? req.body : undefined);
      const response = await api.handle(new Request(url, { method: req.method, headers, body: payload }));
      res.status(response.status);
      for (const [key, value] of response.headers) res.set(key, value);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.status(500).set("Cache-Control", "no-store").json({ error: "Unexpected server error." }); }
  });
  app.use("/api", (error, req, res, next) => {
    if (error?.type === "entity.too.large") return res.status(413).set("Cache-Control", "no-store").json({ error: "Request is too large." });
    return res.status(400).set("Cache-Control", "no-store").json({ error: "Invalid request body." });
  });
  return app;
}
