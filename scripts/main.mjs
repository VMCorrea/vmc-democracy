import {ID,t,get,set,esc,uid,report} from "./common.mjs";
import {cast,validate,snapshot,runoff,defaults} from "./poll.mjs";
import {Editor,Models} from "./editor.mjs";
import {Ballot,card,progress} from "./view.mjs";

const active = () => get("active");
const now = () => game.time.serverTime;
// After the result is published no private ballots are needed to resolve a tie.
const owner = p => p.phase==="tie" && !game.users.get(p.host)?.active
  ? game.users.activeGM : game.users.get(p.host);
const host = p => owner(p)?.id===game.user.id;
const participant = p => p.users?.includes(game.user.id);
const canOpen = p => p.phase==="open" ? game.user.isGM || participant(p) : p.phase==="tie" && host(p);
const chat = data => ChatMessage.create({...data,speaker:{alias:"VMC Democracy"}});
let panel, last, queue = Promise.resolve(), timeout;

// Serialize actions on the receiving GM, including simultaneous last votes.
function serial(task) {
  const next = queue.then(task);
  queue = next.catch(()=>{});
  return next;
}
function request(user,data) {
  if (!user?.active) throw Error("offline");
  if (user.id===game.user.id) return receive(data,{user});
  return user.query(ID,data,{timeout:15000});
}

// Ballot choices stay in the host's browser. World settings only receive a filtered snapshot.
const storageKey = () => ID+"."+game.world.id+"."+game.user.id;
function ballots(p) {
  const stored = JSON.parse(localStorage.getItem(storageKey()) || "{}");
  if (stored.id!==p.id && p.voted.length) throw Error("missing");
  return stored.id===p.id ? stored.votes : {};
}
async function publish(p,votes) {
  const before = localStorage.getItem(storageKey());
  localStorage.setItem(storageKey(),JSON.stringify({id:p.id,votes}));
  try {
    await set("active",snapshot(p,votes));
  } catch (error) {
    if (before) localStorage.setItem(storageKey(),before);
    else localStorage.removeItem(storageKey());
    throw error;
  }
}
async function start(config) {
  const error = validate(config);
  if (error) throw Error(error);
  await request(game.users.activeGM,{action:"start",config});
}
async function open(config,user,previous) {
  if (!user.active || !user.isGM || (!previous && game.users.activeGM?.id!==game.user.id)) throw Error("closed");
  if (active().id && active().id!==previous?.id) throw Error("busy");
  const p = Object.fromEntries(Object.keys(defaults).map(k=>[k,config[k]]));
  const error = validate(p);
  if (error) throw Error(error);
  if (p.type==="binary") p.options = ["yes","no"].map(key=>({label:t(key)}));
  const users = game.users.filter(u=>u.active && !u.isGM).map(u=>u.id);
  if (p.includeGM) users.push(user.id);
  if (!users.length) throw Error("none");
  Object.assign(p,{users,host:user.id,id:uid(),phase:"open",voted:[],end:p.seconds?now()+p.seconds*1000:0});
  const message = await chat({content:`<h3>${esc(p.question)}</h3>`,flags:{[ID]:{poll:p.id}}});
  p.message = message.id;
  try {
    await set("active",snapshot(p,{}));
  } catch (error) {
    await message.delete();
    throw error;
  }
}
async function finish(p,votes) {
  const final = snapshot({...p,phase:"done"},votes,true);
  const result = await chat({content:card(final)});
  const tie = final.winners.length>1;
  try {
    await set("active",tie ? {...final,phase:"tie"} : {});
  } catch (error) {
    await result.delete();
    throw error;
  }
  localStorage.removeItem(storageKey());
  await game.messages.get(p.message)?.delete();
}
async function handle({action,id,choices,config},user) {
  if (action==="start") return open(config,user);
  const p = active();
  if (!p.id || p.id!==id || !host(p)) throw Error("closed");
  if (action==="mine" && p.phase==="open" && p.users.includes(user.id)) return ballots(p)[user.id] ?? null;
  if (action==="vote") {
    if (p.phase!=="open") throw Error("closed");
    const votes = cast(p,ballots(p),user.id,choices,now());
    await publish(p,votes);
    if (p.auto && Object.keys(votes).length===p.users.length) await finish(p,votes);
    return true;
  }
  if (user.id!==owner(p)?.id || !user.isGM) throw Error("closed");
  if (p.phase==="tie") {
    if (action==="runoff") return open(runoff(p),user,p);
    if (action==="draw") {
      const roll = await new Roll("1d"+p.winners.length).evaluate();
      const winner = p.options[p.winners[roll.total-1]];
      await roll.toMessage({flavor:`${esc(p.question)} · ★ ${esc(winner.label)}`});
    } else if (action!=="keep") throw Error("closed");
    await set("active",{});
  } else if (action==="finish") await finish(p,ballots(p));
  else if (action==="remind") await set("active",{...p,reminder:uid()});
  else if (action==="cancel") await cancel(p);
}
async function cancel(p) {
  await set("active",{});
  if (host(p)) localStorage.removeItem(storageKey());
  await game.messages.get(p.message)?.delete();
  await chat({content:`<p>${esc(p.question)} · ${t("cancelled")}</p>`});
}
function receive(data,{user}) {
  return serial(()=>handle(data,user));
}

async function show(p) {
  if (!canOpen(p)) return;
  if (panel?.poll.id!==p.id) {
    panel = new Ballot(p,(action,choices)=>{
      if (action==="cancel" && game.user.isGM && !host(p) && !game.users.get(p.host)?.active && active().id===p.id)
        return cancel(p);
      return request(owner(p),{action,id:p.id,choices});
    });
  }
  const app = panel;
  app.onDismiss = () => { if (panel===app) panel = null; };
  app.poll = p;
  if (host(p) && p.phase==="open") {
    try { app.votes = ballots(p); app.mine = app.votes[game.user.id]; }
    catch (error) { report(error); }
  }
  await app.show();
  if (p.phase==="open" && !host(p) && p.voted.includes(game.user.id) && !app.mine) {
    app.mine = await request(game.users.get(p.host),{action:"mine",id:p.id});
    if (app.rendered) app.render();
  }
}
function decorate(root,p) {
  root.querySelector(".vd-live")?.remove();
  if (p.phase!=="open") return;
  const live = document.createElement("div");
  live.className = "vd-live";
  live.innerHTML = `<small>${t(p.privacy)}</small>${progress(p)}`;
  if (canOpen(p)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t("open");
    b.onclick = () => show(active()).catch(report);
    live.append(b);
  }
  root.querySelector(".message-content")?.append(live);
}
function sync() {
  const p = active();
  const old = last;
  last = p;
  const changed = old?.id!==p.id || old?.phase!==p.phase;
  if (changed) {
    panel?.close();
    panel = null;
    if (ui.controls?.rendered) ui.controls.render({reset:true});
    if ((p.phase==="open" && canOpen(p)) || (old?.phase==="open" && canOpen(old))) {
      foundry.audio.AudioHelper.play({src:"sounds/notify.wav", volume:p.phase==="open" ? 0.35 : 0.15});
    }
  }
  if (p.message) document.querySelectorAll(`[data-message-id="${p.message}"]`).forEach(root=>decorate(root,p));
  if (!p.id) return;
  const remind = old?.reminder!==p.reminder && participant(p) && !p.voted.includes(game.user.id);
  if (changed || panel || remind) show(p).catch(report);
}

function tick() {
  document.querySelectorAll("[data-vd-time]").forEach(el=>{
    const s = Math.max(0,Math.ceil((Number(el.dataset.vdTime)-now())/1000));
    el.textContent = Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
  });
  const p = active();
  if (p.phase==="open" && host(p) && p.end && now()>=p.end && timeout!==p.id) {
    timeout = p.id;
    receive({id:p.id,action:"finish"},{user:game.user}).catch(report);
  }
}

Hooks.once("init",()=>{
  CONFIG.queries[ID] = receive;
  game.settings.register(ID,"models",{scope:"world",config:false,type:Object,default:{}});
  game.settings.register(ID,"active",{scope:"world",config:false,type:Object,default:{},
    onChange:()=>{ if (game.ready) sync(); }});
  game.settings.registerMenu(ID,"templates",{name:"VMCDEM.models",label:"VMCDEM.models",
    icon:"fa-solid fa-bolt",type:Models,restricted:true});
});
Hooks.once("ready",()=>{
  const p = active();
  if (p.phase!=="open" || !host(p)) localStorage.removeItem(storageKey());
  sync();
  setInterval(tick,1000);
});
Hooks.on("renderChatMessageHTML",(message,root)=>{
  const id = message.getFlag(ID,"poll");
  if (id && id===active().id) decorate(root,active());
});
Hooks.on("getSceneControlButtons",controls=>{
  const tools = controls.tokens?.tools;
  if (!tools) return;
  const add = (key,icon,onChange)=>{
    const name = ID+"-"+key;
    tools[name] = {name,title:"VMCDEM."+key,icon:"fa-solid fa-"+icon,button:true,
      order:Object.keys(tools).length+1,onChange};
  };
  const p = active();
  if (canOpen(p)) add(game.user.isGM?"manage":"open","check-to-slot",()=>show(active()).catch(report));
  else if (!p.id && game.user.isGM) {
    add("quick","bolt",()=>new Editor("quick",null,null,start).show());
    add("new","square-poll-vertical",()=>new Editor("new",null,null,start).show());
  }
});

Hooks.on("userConnected",user=>{
  if (!game.ready || !user.isGM || !game.user.isGM) return;
  const p = active();
  if (!p.id) return;
  if (ui.controls?.rendered) ui.controls.render({reset:true});
  if (p.phase==="tie" && !host(p)) {
    panel?.close();
    panel = null;
  } else if (panel || p.phase==="tie") show(p).catch(report);
});
