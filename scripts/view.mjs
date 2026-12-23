import {Panel,t,button,esc,confirmAction} from "./common.mjs";
import {tally} from "./poll.mjs";

const names = ids => ids.map(id => esc(game.users.get(id)?.name ?? "?")).join(", ");
const image = o => o.image ? `<img src="${esc(o.image)}" alt="">` : "";
const header = p => `<h3>${esc(p.question)}</h3><p>${esc(p.description)}</p>
  <small>${t(p.type)} ${p.type==="multi" ? "("+t("limit")+" "+p.limit+")" : ""} · ${t(p.privacy)}</small>`;
export const progress = p => `<div>${t("votes")} · ${p.voted.length}/${p.users.length}
  ${p.end && p.phase==="open" ? `<strong data-vd-time="${p.end}"></strong>` : ""}</div>`;

export function results(p) {
  const {counts,winners,abstentions,ballots} = p;
  const voters = p.voted.length - abstentions;
  return p.options.map((o,i) => {
    const percent = voters ? Math.round(100*counts[i]/voters) : 0;
    const who = ballots ? names(p.voted.filter(id=>ballots[id].includes(i))) : "";
    return `<div class="vd-result">${image(o)}${winners.includes(i) ? "★ " : ""}${esc(o.label)}
      <strong>${counts[i]} (${percent}%)</strong>
      <div class="vd-track"><div style="width:${percent}%"></div></div><small>${who}</small></div>`;
  }).join("") + (abstentions ? `<p>${t("blank")} · ${abstentions}</p>` : "") +
    (!winners.length ? t("empty") : winners.length>1 ? t("tie") : "");
}
export const card = p => `<section class="vd-card"><h4>VMC Democracy · ${t("result")}</h4>
  ${header(p)}${progress(p)}${results(p)}</section>`;

export class Ballot extends Panel {
  constructor(p,command) {
    super({window:{title:"VMC Democracy"}});
    this.poll = p;
    this.command = command;
  }
  async _onClose(options) {
    this.onDismiss?.();
    await super._onClose(options);
  }
  async _renderHTML() {
    const p = this.poll;
    const host = game.user.id===p.host;
    if (p.phase==="tie") return `<div class="vd-stack">${header(p)}${results(p)}
      ${button("runoff","runoff")}${button("draw","draw")}${button("keep","keep")}</div>`;
    const voted = p.voted.includes(game.user.id);
    const eligible = p.users.includes(game.user.id);
    const input = p.type==="multi" ? "checkbox" : "radio";
    const selected = this.draft ?? this.mine ?? [];
    const locked = voted && !p.change;
    const options = p.options.map((o,i)=>`<label class="vd-row">
      <input type="${input}" name="vote" value="${i}" ${selected.includes(i)?"checked":""} ${locked?"disabled":""}>
      ${image(o)}${esc(o.label)}</label>`).join("");
    const privateView = host && p.privacy==="private" && this.votes;
    const data = privateView ? {...p,...tally(p,this.votes),ballots:this.votes} : p;
    return `<div class="vd-stack">${header(p)}${progress(p)}
      ${eligible ? options : ""}
      ${voted ? `<strong>✓ ${t("recorded")}</strong>` : ""}
      ${eligible && !locked ? `<div class="vd-row">${p.abstain?button("blank","blank"):""}${button("vote","vote")}</div>` : ""}
      ${p.partial || privateView ? results(data) : ""}
      ${host ? `<p>${t("pending")} · ${names(p.users.filter(id=>!p.voted.includes(id))) || "—"}</p>
        ${button("remind","remind")}
        <div class="vd-row">${button("cancel","cancel")}${button("finish","finish")}</div>` :
        `<small>${t("owner")} · ${names([p.host])}</small>`}
      ${game.user.isGM && !host && !game.users.get(p.host)?.active ? button("cancel","cancel") : ""}
      </div>`;
  }
  _replaceHTML(html,root) {
    super._replaceHTML(html,root);
    root.onchange = () => {
      this.draft = Array.from(root.querySelectorAll("[name=vote]:checked"),el=>Number(el.value));
    };
  }
  async act(action) {
    if (action==="cancel" && !await confirmAction("cancel")) return;
    if (action==="vote" || action==="blank") {
      const choices = action==="blank" ? [] : this.draft ?? this.mine ?? [];
      if (action==="vote" && !choices.length) throw Error("invalid");
      await this.command("vote",choices);
      this.mine = choices;
      this.draft = undefined;
      ui.notifications.info(t("recorded"));
      if (this.rendered) this.render();
    } else await this.command(action);
  }
}
