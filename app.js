(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const symbols = ["R_10", "R_25", "R_50", "R_75", "R_100"];
  const names = { R_10: "Volatility 10", R_25: "Volatility 25", R_50: "Volatility 50", R_75: "Volatility 75", R_100: "Volatility 100" };
  const history = Object.fromEntries(symbols.map((s) => [s, []]));
  let selected = "R_10";
  let marketSocket = null;
  let accountSocket = null;
  let marketReconnect = null;
  let accountConnected = false;

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function setSocketStatus(value) {
    setText("socketStatus", value);
    setText("marketStatus", value === "Live market data" ? "Market data live" : value);
  }

  function renderChart() {
    const canvas = $("chart");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);
    const values = history[selected];
    if (values.length < 2) {
      ctx.fillStyle = "#91a9a0";
      ctx.font = "12px sans-serif";
      ctx.fillText("Waiting for live ticks…", 12, 24);
      return;
    }
    const min = Math.min(...values), max = Math.max(...values);
    const span = max - min || 1;
    ctx.strokeStyle = "#1b3b30";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = "#20d5b4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    values.forEach((v, i) => {
      const x = 5 + (i / (values.length - 1)) * (w - 10);
      const y = h - 8 - ((v - min) / span) * (h - 16);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function onTick(symbol, quote) {
    const list = history[symbol];
    list.push(Number(quote));
    if (list.length > 60) list.shift();
    const value = Number(quote).toFixed(2);
    setText(`price-${symbol}`, value);
    setText(`change-${symbol}`, "Live tick");
    if (symbol === selected) {
      setText("currentQuote", value);
      setText("tickCount", `${list.length} ticks`);
      renderChart();
      updateAnalysis();
    }
  }

  function connectPublicMarket() {
    if (marketSocket && (marketSocket.readyState === WebSocket.OPEN || marketSocket.readyState === WebSocket.CONNECTING)) return;
    setSocketStatus("Connecting…");
    try {
      // Public market data only; no account credentials are used here.
      marketSocket = new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
      marketSocket.onopen = () => {
        setSocketStatus("Live market data");
        symbols.forEach((symbol) => {
          marketSocket.send(JSON.stringify({ ticks: symbol, subscribe: 1 }));
        });
      };
      marketSocket.onmessage = (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg?.error) return;
        const tick = msg?.tick || msg?.data?.tick;
        if (tick?.symbol && tick?.quote !== undefined) onTick(tick.symbol, tick.quote);
        if (msg?.data?.symbol && msg?.data?.quote !== undefined) onTick(msg.data.symbol, msg.data.quote);
      };
      marketSocket.onerror = () => setSocketStatus("Market data error");
      marketSocket.onclose = () => {
        setSocketStatus("Reconnecting…");
        clearTimeout(marketReconnect);
        marketReconnect = setTimeout(connectPublicMarket, 4000);
      };
    } catch (_e) {
      setSocketStatus("Market data unavailable");
    }
  }

  function updateAnalysis() {
    const values = history[selected];
    if (values.length < 4) {
      setText("analysis", "Collecting live ticks. No analysis is available yet.");
      return;
    }
    const recent = values.slice(-4);
    const rising = recent.every((v, i) => i === 0 || v > recent[i - 1]);
    const falling = recent.every((v, i) => i === 0 || v < recent[i - 1]);
    let result = "Mixed movement: no clear short-term direction in the last four ticks.";
    if (rising) result = "Short-term momentum is upward across the last four ticks. This is not a prediction or a trade signal.";
    if (falling) result = "Short-term momentum is downward across the last four ticks. This is not a prediction or a trade signal.";
    setText("analysis", `${names[selected]}: ${result}`);
  }

  function selectMarket(symbol) {
    if (!symbols.includes(symbol)) return;
    selected = symbol;
    document.querySelectorAll(".market-card").forEach((button) => {
      button.classList.toggle("active", button.dataset.symbol === symbol);
    });
    setText("chartTitle", names[symbol]);
    setText("symbolLabel", `${symbol} · Synthetic index`);
    const values = history[symbol];
    setText("currentQuote", values.length ? values[values.length - 1].toFixed(2) : "—");
    setText("tickCount", `${values.length} ticks`);
    renderChart();
    updateAnalysis();
  }

  async function connectAccount(event) {
    event.preventDefault();
    const accountId = $("accountId")?.value.trim();
    const tokenInput = $("apiToken");
    const token = tokenInput?.value.trim();
    const message = $("connectMessage");
    if (!accountId || !token) {
      if (message) message.textContent = "Enter your account ID and token.";
      return;
    }
    if (message) message.textContent = "Requesting a secure one-time connection…";
    const submit = $("connectForm")?.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;

    try {
      const response = await fetch("/api/deriv/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, token })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Connection request failed.");
      if (accountSocket) accountSocket.close();
      accountSocket = new WebSocket(payload.url);
      accountSocket.onopen = () => {
        accountConnected = true;
        if (message) message.textContent = "Deriv account connection established. Live market prices are streamed separately.";
        setText("connectTop", "Deriv connected");
      };
      accountSocket.onmessage = (event) => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (data.error && message) message.textContent = `Deriv message: ${data.error.message || "Request error"}`;
      };
      accountSocket.onerror = () => {
        accountConnected = false;
        if (message) message.textContent = "The authenticated WebSocket connection failed. Check your account ID and try again.";
      };
      accountSocket.onclose = () => {
        accountConnected = false;
        setText("connectTop", "Connect Deriv");
      };
    } catch (error) {
      if (message) message.textContent = error.message;
    } finally {
      if (tokenInput) tokenInput.value = "";
      if (submit) submit.disabled = false;
    }
  }

  function addChat(text, who) {
    const chat = $("chat");
    if (!chat) return;
    const bubble = document.createElement("div");
    bubble.className = `bubble ${who}`;
    bubble.textContent = text;
    chat.appendChild(bubble);
    chat.scrollTop = chat.scrollHeight;
  }

  function answerChat(question) {
    const q = question.toLowerCase();
    if (q.includes("risk") || q.includes("loss")) return "Options trading can lose the full stake. Start on demo, use small stakes, and never risk money needed for essentials.";
    if (q.includes("bot") || q.includes("automatic")) return "Automatic order execution is not enabled in this deployed starter. The assistant can show simple tick momentum, but it does not predict prices.";
    if (q.includes("connect")) return "Use a Deriv Personal Access Token with the minimum trade scope, your matching account ID, and the App ID configured by the site owner. Never share your token in chat.";
    if (q.includes("volatility") || q.includes("market")) return "Select a Volatility market above. The dashboard displays recent ticks when the public market stream is available.";
    return "I can explain markets, connection steps and trading risks. I cannot predict the next tick or guarantee profits.";
  }

  document.addEventListener("DOMContentLoaded", async () => {
    connectPublicMarket();
    document.querySelectorAll(".market-card").forEach((button) => {
      button.addEventListener("click", () => selectMarket(button.dataset.symbol));
    });
    $("connectForm")?.addEventListener("submit", connectAccount);
    $("connectTop")?.addEventListener("click", () => $("connect")?.scrollIntoView({ behavior: "smooth" }));
    $("chatForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("chatInput");
      const question = input?.value.trim();
      if (!question) return;
      addChat(question, "user");
      addChat(answerChat(question), "bot");
      input.value = "";
    });
    $("tradeBtn")?.setAttribute("disabled", "disabled");
    if ($("tradeBtn")) $("tradeBtn").textContent = "Trade execution not enabled";
    $("startBot")?.setAttribute("disabled", "disabled");
    $("stopBot")?.setAttribute("disabled", "disabled");
    setText("botStatus", "Disabled");
    setText("botLog", "Automatic order execution is not enabled in this starter build. Use demo practice only until trading operations and risk controls have been fully tested.");
    setText("analysis", "Connect to the live market stream to begin basic tick analysis.");
    try {
      const config = await fetch("/api/config", { cache: "no-store" }).then((r) => r.json());
      if ($("appId")) $("appId").value = config.appId || "Not configured by site owner";
    } catch (_e) {
      if ($("appId")) $("appId").value = "Configuration unavailable";
    }
    window.addEventListener("resize", renderChart);
    selectMarket(selected);
  });
})();