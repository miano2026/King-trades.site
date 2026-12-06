(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const symbols = ["R_10","R_25","R_50","R_75","R_100"];
  const names = {R_10:"Volatility 10",R_25:"Volatility 25",R_50:"Volatility 50",R_75:"Volatility 75",R_100:"Volatility 100"};
  const history = Object.fromEntries(symbols.map(s => [s, []]));
  let selected = "R_10", chartType = "line", marketSocket = null, accountSocket = null, reconnectTimer = null, accountConnected = false;
  const setText = (id,value) => { const el=$(id); if(el) el.textContent=value; };
  function setMarketState(text,online=false){setText("marketStatus",text);setText("dataState",online?"Live":"Offline");const dot=document.querySelector(".market-indicator i");if(dot)dot.classList.toggle("online",online);}
  function drawChart(){
    const canvas=$("chart"), empty=$("chartEmpty"); if(!canvas)return;
    const rect=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1,w=rect.width,h=rect.height;
    if(!w||!h)return; canvas.width=Math.floor(w*ratio);canvas.height=Math.floor(h*ratio);
    const ctx=canvas.getContext("2d");ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const values=history[selected]; if(values.length<2){if(empty)empty.style.display="grid";return;} if(empty)empty.style.display="none";
    const min=Math.min(...values),max=Math.max(...values),span=max-min||1;
    ctx.strokeStyle="#1c3546";ctx.lineWidth=1;
    for(let i=1;i<5;i++){const y=h*i/5;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
    const yOf=v=>h-12-((v-min)/span)*(h-24);
    if(chartType==="line"){
      ctx.beginPath();values.forEach((v,i)=>{const x=8+i/(values.length-1)*(w-16);i?ctx.lineTo(x,yOf(v)):ctx.moveTo(x,yOf(v));});
      ctx.strokeStyle="#11d6c5";ctx.lineWidth=2;ctx.stroke();
      const lastX=w-8,lastY=yOf(values[values.length-1]);ctx.lineTo(lastX,h);ctx.lineTo(8,h);ctx.closePath();const fill=ctx.createLinearGradient(0,0,0,h);fill.addColorStop(0,"#11d6c530");fill.addColorStop(1,"#11d6c500");ctx.fillStyle=fill;ctx.fill();
    }else{
      const step=(w-20)/Math.max(1,values.length-1),body=Math.max(2,Math.min(7,step*.55));
      values.forEach((v,i)=>{const prev=values[Math.max(0,i-1)],x=10+i*step,y=yOf(v),py=yOf(prev),up=v>=prev;ctx.strokeStyle=up?"#4de0b1":"#ff737d";ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,py);ctx.stroke();ctx.fillRect(x-body/2,Math.min(y,py),body,Math.max(2,Math.abs(py-y)));});
    }
  }
  function analyse(){
    const v=history[selected];if(v.length<5){setText("analysis","Collecting recent ticks. A short observation will appear after enough live prices arrive.");return;}
    const a=v.slice(-5),up=a.every((n,i)=>!i||n>a[i-1]),down=a.every((n,i)=>!i||n<a[i-1]);
    const first=a[0],last=a[4],delta=((last-first)/first*100);
    let trend="Mixed movement: recent ticks do not show a consistent direction.";
    if(up)trend="Upward movement across the last five ticks.";
    if(down)trend="Downward movement across the last five ticks.";
    setText("analysis",trend+" Observed change: "+(delta>=0?"+":"")+delta.toFixed(3)+"%. This is a descriptive observation, not a forecast or trading signal.");
  }
  function tick(symbol,quote){
    if(!history[symbol])return;const n=Number(quote);if(!Number.isFinite(n))return;
    const a=history[symbol];a.push(n);if(a.length>80)a.shift();
    setText("price-"+symbol,n.toFixed(2));setText("change-"+symbol,"Live tick");
    if(symbol===selected){setText("currentQuote",n.toFixed(2));setText("tickCount",a.length+" recent ticks");drawChart();analyse();}
  }
  function selectMarket(symbol){
    if(!symbols.includes(symbol))return;selected=symbol;
    document.querySelectorAll("[data-symbol]").forEach(b=>b.classList.toggle("active",b.dataset.symbol===symbol));
    setText("chartTitle",names[symbol]);setText("statMarket",names[symbol]);setText("symbolLabel",symbol+" · Synthetic index");
    const a=history[symbol];setText("currentQuote",a.length?a[a.length-1].toFixed(2):"—");setText("tickCount",a.length+" recent ticks");drawChart();analyse();
  }
  function connectPublicMarket(){
    if(marketSocket&&(marketSocket.readyState===WebSocket.OPEN||marketSocket.readyState===WebSocket.CONNECTING))return;
    setMarketState("Connecting…");
    try{
      marketSocket=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
      marketSocket.onopen=()=>{setMarketState("Market feed connected",true);symbols.forEach(s=>marketSocket.send(JSON.stringify({ticks:s,subscribe:1})));};
      marketSocket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.error)return;const t=m.tick||m.data?.tick;if(t?.symbol&&t.quote!==undefined)tick(t.symbol,t.quote);else if(m.data?.symbol&&m.data?.quote!==undefined)tick(m.data.symbol,m.data.quote);};
      marketSocket.onerror=()=>setMarketState("Feed error");
      marketSocket.onclose=()=>{setMarketState("Reconnecting…");clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connectPublicMarket,5000);};
    }catch{setMarketState("Feed unavailable");}
  }
  function setAccountState(connected){
    accountConnected=connected;const dot=$("accountDot");if(dot)dot.classList.toggle("online",connected);
    setText("connectTopLabel",connected?"Deriv account connected":"Not connected");
    if($("disconnectButton"))$("disconnectButton").disabled=!connected;
    if($("connectButton"))$("connectButton").disabled=connected;
  }
  async function connectAccount(e){
    e.preventDefault();const accountId=$("accountId").value.trim(),tokenField=$("apiToken"),token=tokenField.value.trim();
    if(!accountId||!token){setText("connectMessage","Enter both your account ID and Personal Access Token.");return;}
    const button=$("connectButton");button.disabled=true;setText("connectMessage","Requesting a secure Deriv connection…");
    try{
      const r=await fetch("/api/deriv/otp",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accountId,token})});
      const data=await r.json();if(!r.ok)throw new Error(data.error||"Deriv connection was rejected.");
      if(accountSocket)accountSocket.close();
      accountSocket=new WebSocket(data.url);
      accountSocket.onopen=()=>{setAccountState(true);setText("connectMessage","Authenticated WebSocket connected. Your token has not been saved.");};
      accountSocket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.error)setText("connectMessage","Deriv: "+(m.error.message||"Request error"));};
      accountSocket.onerror=()=>{setAccountState(false);setText("connectMessage","Could not establish the account connection. Check the account ID and token permissions.");};
      accountSocket.onclose=()=>setAccountState(false);
    }catch(err){setText("connectMessage",err.message||"Connection failed.");}
    finally{tokenField.value="";button.disabled=false;}
  }
  function disconnect(){if(accountSocket){accountSocket.close();accountSocket=null;}setAccountState(false);setText("connectMessage","Deriv account disconnected.");}
  document.addEventListener("DOMContentLoaded",()=>{
    connectPublicMarket();
    document.querySelectorAll("[data-symbol]").forEach(b=>b.addEventListener("click",()=>selectMarket(b.dataset.symbol)));
    document.querySelectorAll("[data-chart]").forEach(b=>b.addEventListener("click",()=>{chartType=b.dataset.chart;document.querySelectorAll("[data-chart]").forEach(x=>x.classList.toggle("active",x===b));drawChart();}));
    $("connectForm").addEventListener("submit",connectAccount);
    $("disconnectButton").addEventListener("click",disconnect);
    $("connectTop").addEventListener("click",()=>$("connect").scrollIntoView({behavior:"smooth"}));
    $("refreshData").addEventListener("click",()=>{if(marketSocket)marketSocket.close();connectPublicMarket();});
    $("analyzeButton").addEventListener("click",analyse);
    window.addEventListener("resize",drawChart);
    selectMarket(selected);
    setText("connectMessage","No account credentials are stored in this browser.");
  });
})();