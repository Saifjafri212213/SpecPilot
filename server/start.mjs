import express from "express";
import { fileURLToPath } from "node:url";
import { createApp } from "./express.mjs";

const app = createApp();
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
app.use(express.static(dist));
app.get("*", (req, res) => res.sendFile("index.html", { root: dist }));
const port = Number(process.env.PORT || 3000);
app.listen(port, "127.0.0.1", () => console.log(`SpecPilot: http://localhost:${port}`));
