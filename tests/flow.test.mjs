import assert from "node:assert/strict";
import test from "node:test";
import {defaults} from "../scripts/poll.mjs";

const hooks={}, settings={}, values={}, messages=new Map(), storage=new Map();
const gm={id:"gm",isGM:true,active:true}, a={id:"a",name:"Alice",active:true}, b={id:"b",name:"Bob",active:true};
const users=Object.assign([gm,a,b],{activeGM:gm,get:id=>users.find(u=>u.id===id)});
let seq=0, tick, menu;
const id=()=>String(++seq);
if (process.env.VMC_JSDOM) {
  const {JSDOM}=await import(process.env.VMC_JSDOM);
  const {window}=new JSDOM("<body></body>",{url:"http://localhost"});
  globalThis.document=window.document;
  globalThis.Node=window.Node;
  Object.defineProperty(globalThis,"localStorage",{value:window.localStorage});
}
const dom=!!globalThis.document;
globalThis.document ??= {querySelectorAll:()=>[]};
if (!dom) Object.defineProperty(globalThis,"localStorage",{value:{
  getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
}});
globalThis.Hooks={on:(k,f)=>hooks[k]=f,once:(k,f)=>hooks[k]=f};
globalThis.CONFIG={queries:{}};
globalThis.ui={notifications:{info(){},warn:console.warn}};
globalThis.foundry={utils:{randomID:id},audio:{AudioHelper:{play(){}}},applications:{api:{
  ApplicationV2:class {
    async render() {
      this.rendered=true;
      const html=await this._renderHTML();
      if (!dom) return;
      if (!this.el) this.el=document.body.appendChild(document.createElement("section"));
      this._replaceHTML(html,this.el);
    }
    close(){this.rendered=false;this.el?.remove();}
  }
}}};
globalThis.ChatMessage={create: async data=>{
  const msg={id:id(),...data,delete:()=>messages.delete(msg.id)};
  messages.set(msg.id,msg);
  return msg;
}};
globalThis.game={ready:true,user:gm,users,messages,world:{id:"world"},time:{serverTime:10},
  i18n:{localize:k=>k,has:()=>true},settings:{
    register:(_,k,v)=>{settings[k]=v;values[k]=v.default;},
    registerMenu:(_,k,v)=>{menu=v.type;},
    get:(_,k)=>values[k],
    set:async(_,k,v)=>{values[k]=structuredClone(v);settings[k].onChange?.();}
  }};
await import("../scripts/main.mjs");
hooks.init();
const interval=globalThis.setInterval;
globalThis.setInterval=fn=>{tick=fn;};
hooks.ready();
globalThis.setInterval=interval;
const send=(user,action,extra={})=>CONFIG.queries["vmc-democracy"]({action,id:values.active.id,...extra},{user});
const start=(config={})=>send(game.user,"start",{config:{...defaults,question:"Q?",...config}});
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test("votos simultâneos, reconexão, apuração e segundo turno",async()=>{
  await assert.rejects(send(a,"start",{config:defaults}));
  await start();
  await assert.rejects(start(),/busy/);
  const vote=u=>send(u,"vote",{choices:[0]});
  await vote(a);
  assert.deepEqual(await send(a,"mine"),[0]);
  assert.equal(await send(b,"mine"),null);
  assert.equal(values.active.ballots,undefined);
  await Promise.all([vote(a),send(b,"vote",{choices:[1]})]);
  assert.equal(values.active.phase,"tie");
  assert.equal(messages.size,1);
  assert.doesNotMatch([...messages.values()][0].content,/Alice|Bob/);
  await send(gm,"runoff");
  assert.equal(values.active.phase,"open");
  assert.deepEqual(values.active.voted,[]);
  await Promise.all([vote(a),vote(b)]);
  assert.deepEqual(values.active,{});
  assert.equal(messages.size,2);
});
test("manual, cancelamento, temporizador, público e sem votos",async()=>{
  await start({privacy:"public",auto:false});
  await send(a,"vote",{choices:[1]});
  await assert.rejects(send(b,"finish"));
  await send(gm,"finish");
  assert.match([...messages.values()].at(-1).content,/Alice/);
  await start();
  await send(gm,"cancel");
  assert.deepEqual(values.active,{});
  await start();
  game.time.serverTime=values.active.end;
  tick();
  await flush();
  assert.deepEqual(values.active,{});
  assert.match([...messages.values()].at(-1).content,/VMCDEM.empty/);
});
test("janelas e seleção do modelo",{skip:!dom},async()=>{
  const tools={};
  hooks.getSceneControlButtons({tokens:{tools}});
  await tools["vmc-democracy-quick"].onChange();
  const el=s=>document.querySelector(s);
  el("[name=question]").value="Teste";
  el("[name=model]").value="group";
  el("[name=model]").dispatchEvent(new document.defaultView.Event("change",{bubbles:true}));
  await flush();
  assert.equal(el("[name=question]").value,"Teste");
  assert.equal(el("[data-options]").hidden,false);
  el("[data-do=custom]").click();
  await flush();
  assert.equal(el("[name=seconds]").value,"60");
  assert.equal(el("[name=question]").value,"Teste");
  document.querySelectorAll("[name=choice]").forEach((e,i)=>e.value="Opção "+i);
  el("[data-do=start]").click();
  await flush();
  assert.equal(values.active.options.length,2);
  el("[data-do=finish]").click();
  await flush();
  assert.deepEqual(values.active,{});
  await new menu().show();
  el('[data-id=rating] [data-do=favorite]').click();
  await flush();
  assert.equal(values.models.favorite,"rating");
});

test("outro mestre resolve empate e sorteio usa somente os empatados",async()=>{
  await start();
  await send(a,"vote",{choices:[0]});
  await send(b,"vote",{choices:[1]});
  const other={id:"other",active:true,isGM:true};
  users.push(other);
  gm.active=false;
  game.user=users.activeGM=other;
  hooks.userConnected(gm);
  await send(other,"keep");
  assert.deepEqual(values.active,{});
  await start();
  await send(a,"vote",{choices:[0]});
  await send(b,"vote",{choices:[1]});
  let flavor;
  globalThis.Roll=class {
    constructor(formula){assert.equal(formula,"1d2");}
    evaluate(){this.total=2;return this;}
    toMessage(data){flavor=data.flavor;}
  };
  await send(other,"draw");
  assert.match(flavor,/VMCDEM.no/);
  assert.deepEqual(values.active,{});
});
