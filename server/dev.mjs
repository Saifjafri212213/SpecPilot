import { createServer as createHttpServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { createApp } from "./express.mjs";

const app = createApp();
const server = createHttpServer(app);
const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });
app.use(vite.middlewares);
const port = Number(process.env.PORT || 3000);
server.listen(port, "127.0.0.1", () => console.log(`SpecPilot: http://localhost:${port}`));
