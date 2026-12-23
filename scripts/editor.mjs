import {defaults,templates,validate} from "./poll.mjs";
import {Panel,t,get,set,esc,uid,button,confirmAction} from "./common.mjs";

function library() {
  const data = get("models");
  return data.items ? structuredClone(data) : {favorite:"quick",items:templates(t)};
}
const select = (name,values,current) => `<label>${t(name)}<select name="${name}">${values.map(([v,label]) =>
  `<option value="${esc(v)}" ${v===current?"selected":""}>${esc(label)}</option>`).join("")}</select></label>`;
const field = (name,value,type="text") => `<label>${t(name)}<input type="${type}" name="${name}" value="${esc(value)}"></label>`;
const switches = ["change","abstain","partial","includeGM","auto"];

export class Models extends Panel {
  static DEFAULT_OPTIONS = {window:{title:"VMCDEM.models"}};
  async _renderHTML() {
    const {items,favorite} = library();
    return `<div class="vd-stack">${button("add","addModel")}${items.map(p =>
      `<div class="vd-row" data-id="${p.id}">
      ${button("favorite","favorite",favorite===p.id?"star":"circle")}
      <div class="vd-fill"><strong>${esc(p.name)}</strong><br><small>${summary(p)}</small></div>
      ${button("edit","edit","pen")}${button("copy","copy","copy")}${button("delete","delete","trash")}
      </div>`).join("")}${button("restore","restore")}</div>`;
  }
  async act(action,_,b) {
    const data = library();
    const id = b.closest("[data-id]")?.dataset.id;
    const item = data.items.find(i => i.id===id);
    switch (action) {
      case "add": return new Editor("model",defaults,this).show();
      case "edit": return new Editor("model",item,this).show();
      case "copy": return new Editor("model",{...item,id:undefined,name:item.name+" (2)"},this).show();
      case "favorite": data.favorite = id; break;
      case "delete":
        if (id===data.favorite) throw Error("replace");
        if (!await confirmAction("delete")) return;
        data.items = data.items.filter(i => i.id!==id);
        break;
      case "restore": {
        if (!await confirmAction("restore")) return;
        const original = templates(t);
        data.items = original.concat(data.items.filter(i => !original.some(o => o.id===i.id)));
        break;
      }
    }
    await set("models",data);
    return this.render();
  }
}

function summary(p) {
  return [t(p.type),t(p.privacy),p.seconds ? p.seconds+"s" : t("unlimited")].join(" · ");
}

function row(o={}) {
  return `<div class="vd-row vd-choice" draggable="true">
    <i class="fa-solid fa-grip-vertical"></i>
    <input name="choice" placeholder="${t("option")}" value="${esc(o.label)}">
    <input type="hidden" name="image" value="${esc(o.image)}">
    ${o.image ? `<img src="${esc(o.image)}" alt="">${button("clear","removeImage","xmark")}` : ""}
    ${button("image","image","image")}${button("remove","delete","trash")}</div>`;
}

export class Editor extends Panel {
  constructor(mode,source,parent,start) {
    super({window:{title:t(mode)}});
    this.mode = mode;
    this.parentPanel = parent;
    this.startPoll = start;
    const data = library();
    this.p = structuredClone(source ?? (mode==="quick" ? data.items.find(i=>i.id===data.favorite) : defaults));
  }
  async _renderHTML() {
    const p = this.p;
    const quick = this.mode==="quick";
    const options = p.options.length ? p.options : [{},{}];
    return `<div class="vd-stack">
      ${quick ? select("model",library().items.map(i=>[i.id,i.name]),p.id) : ""}
      ${this.mode==="model" ? field("name",p.name) : ""}
      ${field("question",p.question)}
      ${quick ? `<small>${summary(p)}</small>` : `
        <label>${t("description")}<textarea name="description" rows="2">${esc(p.description)}</textarea></label>
        ${select("type",["binary","single","multi"].map(k=>[k,t(k)]),p.type)}
        ${select("privacy",["public","private","anonymous"].map(k=>[k,t(k)]),p.privacy)}`}
      <div class="vd-stack" data-options ${p.type==="binary"?"hidden":""}>
        <div class="vd-stack" data-list>${options.map(row).join("")}</div>
        ${button("add","add")}
        <div data-limit ${p.type==="multi"?"":"hidden"}>${field("limit",p.limit,"number")}</div>
      </div>
      ${quick ? "" : field("seconds",p.seconds,"number")+switches.map(k =>
        `<label class="vd-check"><input type="checkbox" name="${k}" ${p[k]?"checked":""}>${t(k)}</label>`).join("")}
      <div class="vd-row">
        ${quick ? button("custom","custom") : button("save","save")}
        ${this.mode==="model"?"":button("start","start")}
      </div></div>`;
  }
  _replaceHTML(html,root) {
    super._replaceHTML(html,root);
    this.root = root;
    root.onchange = e => {
      const {name,value} = e.target;
      if (name==="model") {
        const question = root.querySelector("[name=question]").value;
        const item = library().items.find(i=>i.id===value);
        this.p = {...item,question:question || item.question};
        this.render();
      }
      if (name==="type") {
        root.querySelector("[data-options]").hidden = value==="binary";
        root.querySelector("[data-limit]").hidden = value!=="multi";
      }
    };
    root.onkeydown = e => {
      if (e.key==="Enter" && !e.isComposing && e.target.name==="question" &&
          this.mode==="quick" && this.p.type==="binary") {
        e.preventDefault();
        root.querySelector("[data-do=start]").click();
      }
    };
    let drag;
    root.ondragstart = e => { drag = e.target.closest(".vd-choice"); };
    root.ondragover = e => { if (drag) e.preventDefault(); };
    root.ondragend = () => { drag = null; };
    root.ondrop = e => {
      const dest = e.target.closest(".vd-choice");
      if (!drag || !dest || drag===dest) return;
      e.preventDefault();
      if (drag.compareDocumentPosition(dest) & Node.DOCUMENT_POSITION_FOLLOWING) dest.after(drag);
      else dest.before(drag);
    };
  }
  read() {
    const p = {...this.p};
    for (const el of this.root.querySelectorAll("[name]")) {
      if (["choice","image","model"].includes(el.name)) continue;
      p[el.name] = el.type==="checkbox" ? el.checked : el.type==="number" ? el.valueAsNumber : el.value.trim();
    }
    p.options = p.type==="binary" ? [] : Array.from(this.root.querySelectorAll(".vd-choice"),r=>({
      label:r.querySelector("[name=choice]").value.trim(), image:r.querySelector("[name=image]").value
    })).filter(o=>o.label || o.image);
    return p;
  }
  async act(action,_,b) {
    const r = b.closest(".vd-choice");
    if (action==="add") return this.root.querySelector("[data-list]").insertAdjacentHTML("beforeend",row());
    if (action==="remove") return r.remove();
    const changeImage = image => {
      r.outerHTML = row({label:r.querySelector("[name=choice]").value,image});
    };
    if (action==="clear") return changeImage("");
    if (action==="image") return new foundry.applications.apps.FilePicker({
      type:"image",callback:changeImage
    }).render({force:true});
    const p = this.read();
    if (action==="custom") {
      await new Editor("new",p,null,this.startPoll).show();
      return this.close();
    }
    if (action==="save" && this.mode!=="model") {
      return new Editor("model",{...p,id:undefined,name:""}).show();
    }
    const error = validate(p,action==="save");
    if (error) throw Error(error);
    if (action==="save") {
      const data = library();
      const index = data.items.findIndex(i=>i.id===p.id);
      if (index<0) data.items.push({...p,id:uid()});
      else data.items[index] = p;
      await set("models",data);
      this.parentPanel?.render();
      ui.notifications.info(t("saved"));
    } else await this.startPoll(p);
    await this.close();
  }
}
