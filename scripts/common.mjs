export const ID = "vmc-democracy";
export const t = key => game.i18n.localize("VMCDEM."+key);
export const get = key => game.settings.get(ID,key);
export const set = (key,value) => game.settings.set(ID,key,value);
export const uid = () => foundry.utils.randomID();
export const esc = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
export const button = (action, label, icon="", value="") =>
  `<button type="button" data-do="${action}" data-value="${esc(value)}" title="${esc(t(label))}">${icon ? `<i class="fa-solid fa-${icon}"></i>` : t(label)}</button>`;
export const confirmAction = key => foundry.applications.api.DialogV2.confirm({
  window:{title:"VMC Democracy"}, content:`<p>${t(key)}?</p>`
});
export function report(error) {
  const key = "VMCDEM."+error.message;
  if (!game.i18n.has(key)) console.error(ID,error);
  ui.notifications.warn(game.i18n.has(key) ? t(error.message) : t("offline"));
}

export class Panel extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {classes:["vmc-democracy"],position:{width:470}};
  _replaceHTML(html, root) {
    root.innerHTML = html;
    root.onclick = e => {
      const b = e.target.closest("[data-do]");
      if (!b || b.disabled) return;
      b.disabled = true;
      Promise.resolve(this.act(b.dataset.do,b.dataset.value,b)).catch(report)
        .finally(() => { b.disabled = false; });
    };
  }
  show() { return this.render({force:true}); }
}
