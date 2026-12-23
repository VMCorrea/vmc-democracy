export const defaults = {
  question: "", description: "", type: "binary", privacy: "anonymous", seconds: 30,
  limit: 2, change: true, abstain: false, partial: false, includeGM: false, auto: true,
  options: []
};

export function templates(t) {
  return [
    {...defaults, id:"quick", name:t("decision")},
    {...defaults, id:"group", name:t("group"), type:"single", privacy:"public",
      seconds:60, abstain:true, partial:true, auto:false},
    {...defaults, id:"rating", name:t("rating"), type:"single", seconds:0,
      options:[1,2,3,4,5].map(n => ({label:String(n)}))}
  ];
}

export function validate(p, template = false) {
  if (template ? !p.name : !p.question) return "required";
  if (!Number.isSafeInteger(p.seconds) || p.seconds < 0 || p.seconds > 86400) return "durationError";
  if (p.type === "binary") return;
  const labels = p.options.map(o => o.label.toLowerCase());
  if ((!template || labels.length) && (labels.length < 2 || labels.includes("") ||
    new Set(labels).size !== labels.length)) return "optionsError";
  if (p.type === "multi" && (!Number.isSafeInteger(p.limit) || p.limit < 1 ||
    (labels.length && p.limit > labels.length))) return "limitError";
}

export function cast(p, votes, user, choices, now) {
  if (p.phase !== "open" || !p.users.includes(user) || (p.end && now >= p.end)
    || (!p.change && votes[user])) throw Error("closed");
  if (!Array.isArray(choices) || (!choices.length && !p.abstain)
    || choices.length > (p.type === "multi" ? p.limit : 1)
    || new Set(choices).size !== choices.length
    || choices.some(i => !Number.isInteger(i) || i < 0 || i >= p.options.length)) throw Error("invalid");
  return {...votes, [user]:choices};
}

export function tally(p, votes) {
  const counts = p.options.map((_,i) => Object.values(votes).filter(v => v.includes(i)).length);
  const max = Math.max(...counts);
  const winners = counts.flatMap((n,i) => n && n === max ? [i] : []);
  const abstentions = Object.values(votes).filter(v => !v.length).length;
  return {counts, winners, abstentions};
}

export function snapshot(p, votes, final = false) {
  const result = {...p, voted:Object.keys(votes)};
  if (final || p.partial) Object.assign(result, tally(p,votes));
  if (p.privacy === "public" && (final || p.partial)) result.ballots = votes;
  return result;
}

export function runoff(p) {
  const options = p.winners.map(i => p.options[i]);
  const config = Object.fromEntries(Object.keys(defaults).map(k => [k,p[k]]));
  return {...config, options, limit:Math.min(p.limit,options.length)};
}
