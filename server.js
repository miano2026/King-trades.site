import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "10kb" }));

// The App ID is public application metadata, not a secret.
app.get("/api/config", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ appId: process.env.DERIV_APP_ID || "" });
});

app.post("/api/deriv/otp", async (req, res) => {
  try {
    const { token, accountId } = req.body || {};
    const appId = process.env.DERIV_APP_ID;
    if (!appId) return res.status(503).json({ error: "The site owner must set DERIV_APP_ID in the hosting environment." });
    if (typeof token !== "string" || token.length < 10 || token.length > 3000)
      return res.status(400).json({ error: "Enter a valid Deriv Personal Access Token." });
    if (typeof accountId !== "string" || !/^[A-Za-z0-9_-]{4,40}$/.test(accountId))
      return res.status(400).json({ error: "Check the Deriv account ID." });

    const upstream = await fetch("https://api.derivws.com/trading/v1/options/accounts/" + encodeURIComponent(accountId) + "/otp", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Deriv-App-ID": appId }
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok)
      return res.status(upstream.status).json({ error: data?.errors?.[0]?.message || "Deriv rejected the connection (HTTP " + upstream.status + ")." });

    const url = data?.data?.url;
    if (typeof url !== "string" || !url.startsWith("wss://api.derivws.com/trading/v1/options/ws/"))
      return res.status(502).json({ error: "Deriv did not return a valid WebSocket URL." });
    return res.json({ url });
  } catch {
    return res.status(500).json({ error: "Connection service error. Please try again." });
  }
});

app.use(express.static(path.join(root, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(root, "public", "index.html")));
app.listen(PORT, () => console.log("KINGTRADES.SITE listening on " + PORT));
