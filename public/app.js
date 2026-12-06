(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const symbols = ["R_10", "R_25", "R_50", "R_75", "R_100"];
  const names = { R_10: "Volatility 10", R_25: "Volatility 25", R_50: "Volatility 50", R_75: "Volatility 75", R_100: "Volatility 100" };
  const history = Object.fromEntries(symbols.map((s) => [s, []]));
  let selected = "R_10", marketSocket = null, accountSocket = null, reconnectTimer = null;
  let accountConnected = false, activeAccount = "demo";

  function setText(id, value) { const el = $(id); if (el) el.textContent = value; }
  function status(value) {
    setText("socketStatus", value);
    setText("marketStatus", value === "Live market data" ? "Market data live" : value);
  }
  function drawChart() {
    const canvas = $("chart");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const w = rect.width, h = rect.height, values = history[selected];
    ctx.clearRect(0, 0, w, h);
    if (values.length < 2) {
      ctx.fillStyle = "#91a9a0"; ctx.font = "12px sans-serif";
      ctx.fillText("Waiting for live ticks…", 12, 24); return;
    }
    const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
    ctx.strokeStyle = "#1b3b30"; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const y = h * i / 4; ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
    ctx.strokeStyle = "#20d5b4"; ctx.lineWidth = 2; ctx.beginPath();
    values.forEach((v,i) => { const x = 5 + i / (values.length - 1) * (w - 10); const y = h - 8 - (v-min) / span * (h-16); if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
    ctx.stroke();
  }
  function updateAnalysis() {
    const values = history[selected];
    if (values.length < 4) { setText("analysis", "Collecting live ticks. No analysis is available yet."); return; }
    const recent = values.slice(-4);
    const rising = recent.every((v,i) => i === 0 || v > recent[i-1]);
    const falling = recent.every((v,i) => i === 0 || v < recent[i-1]);
    let result = "Mixed movement: no clear short-term direction in the last four ticks.";
    if (rising) result = "Short-term momentum is upward across the last four ticks. This is not a prediction or a trade signal.";
    if (falling) result = "Short-term momentum is downward across the last four ticks. This is not a prediction or a trade signal.";
    setText("analysis", names[selected] + ": " + result);
  }
  function onTick(symbol, quote) {
    if (!history[symbol]) return;
    const values = history[symbol]; values.push(Number(quote)); if (values.length > 60) values.shift();
    setText("price-" + symbol, Number(quote).toFixed(2));
    setText("change-" + symbol, "Live tick");
    if (symbol === selected) {
      setText("currentQuote", Number(quote).toFixed(2));
      setText("tickCount", values.length + " ticks");
      drawChart(); updateAnalysis();
    }
  }
  function connectPublicMarket() {
    if (marketSocket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(marketSocket.readyState)) return;
    status("Connecting…");
    try {
      marketSocket = new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
      marketSocket.onopen = () => {
        status("Live market data");
        symbols.forEach(symbol => marketSocket.send(JSON.stringify({ ticks: symbol, subscribe: 1 })));
      };
      marketSocket.onmessage = event => {
        let msg; try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.error) return;
        const tick = msg.tick || msg.data?.tick;
        if (tick?.symbol && tick.quote !== undefined) onTick(tick.symbol, tick.quote);
        else if (msg.data?.symbol && msg.data.quote !== undefined) onTick(msg.data.symbol, msg.data.quote);
      };
      marketSocket.onerror = () => status("Market data error");
      marketSocket.onclose = () => { status("Reconnecting…"); clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connectPublicMarket, 4000); };
    } catch (_) { status("Market data unavailable"); }
  }
  function selectMarket(symbol) {
    if (!symbols.includes(symbol)) return;
    selected = symbol;
    document.querySelectorAll(".market-card").forEach(el => el.classList.toggle("active", el.dataset.symbol === symbol));
    setText("chartTitle", names[symbol]); setText("symbolLabel", symbol + " · Synthetic index");
    const values = history[symbol];
    setText("currentQuote", values.length ? values[values.length-1].toFixed(2) : "—");
    setText("tickCount", values.length + " ticks"); drawChart(); updateAnalysis();
  }
  async function connectAccount(event) {
    event.preventDefault();
    const accountId = $("accountId")?.value.trim(), tokenInput = $("apiToken"), token = tokenInput?.value.trim();
    const message = $("connectMessage"), submit = $("connectForm")?.querySelector('button[type="submit"]');
    if (!accountId || !token) { if (message) message.textContent = "Enter your account ID and Personal Access Token."; return; }
    if (message) message.textContent = "Requesting a secure one-time connection…";
    if (submit) submit.disabled = true;
    try {
      const response = await fetch("/api/deriv/otp", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({accountId,token}) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Connection request failed.");
      if (accountSocket) accountSocket.close();
      accountSocket = new WebSocket(payload.url);
      accountSocket.onopen = () => {
        accountConnected = true;
        if (message) message.textContent = "Deriv authenticated connection established. Live public prices are separate.";
        setText("connectTop", "Deriv connected");
        setText("tradeBtn", "Trade execution disabled in this version");
      };
      accountSocket.onmessage = event => {
        let data; try { data = JSON.parse(event.data); } catch { return; }
        if (data.error && message) message.textContent = "Deriv: " + (data.error.message || "Request error");
      };
      accountSocket.onerror = () => { accountConnected = false; if (message) message.textContent = "Authenticated connection failed. Check the account ID and token permissions."; };
      accountSocket.onclose = () => { accountConnected = false; setText("connectTop", "Connect Deriv"); };
    } catch (error) { if (message) message.textContent = error.message; }
    finally { if (tokenInput) tokenInput.value = ""; if (submit) submit.disabled = false; }
  }
  function addChat(message, who) {
    const chat = $("chat"); if (!chat) return;
    const bubble = document.createElement("div"); bubble.className = "bubble " + who; bubble.textContent = message;
    chat.appendChild(bubble); chat.scrollTop = chat.scrollHeight;
  }
  function answerChat(question) {
    const q = question.toLowerCase();
    if (q.includes("risk") || q.includes("loss")) return "Options trading can lose the full stake. Practise on demo and never risk money needed for essentials.";
    if (q.includes("bot") || q.includes("automatic")) return "Automatic order execution is disabled in this release. The dashboard can show basic tick momentum, not predict prices.";
    if (q.includes("connect")) return "Use a Deriv Personal Access Token with only the minimum required permission and the matching account ID. Never share your token with anyone.";
    if (q.includes("volatility") || q.includes("market")) return "Choose a Volatility market in Market Watch. Recent ticks appear when the public market stream is available.";
    return "I can explain Deriv contracts, market data and trading risks. I cannot predict the next tick or guarantee profits.";
  }
  document.addEventListener("DOMContentLoaded", async () => {
    connectPublicMarket();
    document.querySelectorAll(".market-card").forEach(button => button.addEventListener("click", () => selectMarket(button.dataset.symbol)));
    $("connectForm")?.addEventListener("submit", connectAccount);
    $("connectTop")?.addEventListener("click", () => $("connect")?.scrollIntoView({behavior:"smooth"}));
    document.querySelectorAll("[data-account]").forEach(button => button.addEventListener("click", () => {
      activeAccount = button.dataset.account;
      document.querySelectorAll("[data-account]").forEach(el => el.classList.toggle("selected", el === button));
      setText("tradeResult", "Selected " + activeAccount + " account. Trade execution is disabled in this release.");
    }));
    $("chatForm")?.addEventListener("submit", event => {
      event.preventDefault(); const input = $("chatInput"), question = input?.value.trim();
      if (!question) return; addChat(question, "user"); addChat(answerChat(question), "bot"); input.value = "";
    });
    ["tradeBtn","startBot","stopBot"].forEach(id => { if ($(id)) $(id).disabled = true; });
    setText("botStatus", "Stopped");
    setText("botLog", "Automatic order execution is disabled in this release. Use demo practice and review all risks.");
    try {
      const config = await fetch("/api/config", {cache:"no-store"}).then(r => r.json());
      if ($("appId")) $("appId").value = config.appId || "Not configured by site owner";
    } catch (_) { if ($("appId")) $("appId").value = "Configuration unavailable"; }
    window.addEventListener("resize", drawChart);
    selectMarket(selected);
  });
})();