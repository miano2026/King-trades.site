import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));

// The PAT is accepted only for this one request. It is not written to disk,
// logged, stored in a cookie, or kept in server memory.
app.post("/api/deriv/otp", async (req, res) => {
  try {
    const { token, accountId } = req.body || {};
    const appId = process.env.DERIV_APP_ID;

    if (!appId) return res.status(503).json({ error: "The site owner must set DERIV_APP_ID on the server." });
    if (typeof token !== "string" || token.length < 10 || token.length > 3000) {
      return res.status(400).json({ error: "Enter a valid Deriv Personal Access Token." });
    }
    if (typeof accountId !== "string" || !/^[A-Za-z0-9_-]{4,40}$/.test(accountId)) {
      return res.status(400).json({ error: "Enter the correct Deriv account ID." });
    }

    const response = await fetch(
      `https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Deriv-App-ID": appId
        }
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.errors?.[0]?.message || `Deriv rejected the connection (HTTP ${response.status}).`;
      return res.status(response.status).json({ error: message });
    }
    const url = data?.data?.url;
    if (typeof url !== "string" || !url.startsWith("wss://api.derivws.com/")) {
      return res.status(502).json({ error: "Deriv did not return a valid secure WebSocket URL." });
    }
    return res.json({ url });
  } catch {
    return res.status(500).json({ error: "Connection service error. Please try again." });
  }
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`KINGTRADES.SITE listening on ${PORT}`));
