import test from "node:test";
import assert from "node:assert/strict";
import {defaults,cast,tally,runoff,snapshot,validate,templates} from "../scripts/poll.mjs";

const p = {...defaults,question:"?",options:[{label:"X"},{label:"Y"},{label:"Z"}],
  phase:"open",users:["a","b","c"],type:"single",end:100};
test("template livre e pergunta obrigatória no início",()=>{
  for (const model of templates(k=>k)) assert.equal(validate(model,true),undefined);
  assert.equal(validate(defaults),"required");
  assert.equal(validate({...p,options:[]}),"optionsError");
  assert.equal(validate({...p,options:[{label:"X"},{label:"x"}]}),"optionsError");
  assert.equal(validate({...p,type:"multi",limit:4}),"limitError");
});
test("participantes, prazo, limites e voto bloqueado",()=>{
  for (const choices of [[2,1],[],[3],[-1],["0"],null]) assert.throws(()=>cast(p,{},"a",choices,99));
  assert.throws(()=>cast(p,{},"d",[1],99));
  assert.throws(()=>cast(p,{},"a",[1],100));
  assert.throws(()=>cast({...p,change:false},{a:[0]},"a",[1],99));
  assert.deepEqual(cast(p,{a:[0]},"a",[1],99),{a:[1]});
});
test("múltipla, abstenção, empate e segundo turno",()=>{
  const multi = {...p,type:"multi",abstain:true};
  assert.throws(()=>cast(multi,{},"a",[1,1],99));
  assert.throws(()=>cast(multi,{},"a",[0,1,2],99));
  let v = cast(multi,{},"a",[0,2],99);
  v = cast(multi,v,"b",[],99);
  const result = snapshot(multi,v,true);
  assert.equal(result.abstentions,1);
  assert.deepEqual(result.counts,[1,0,1]);
  assert.deepEqual(runoff(result).options,[p.options[0],p.options[2]]);
  assert.deepEqual(tally(p,{}).winners,[]);
  assert.deepEqual(tally(p,{a:[]}).winners,[]);
});
test("escolhas individuais só são públicas com divulgação habilitada",()=>{
  const votes = {a:[0],b:[1]};
  for (const privacy of ["private","anonymous","public"]) {
    const config = {...p,privacy};
    const visible = snapshot(config,votes);
    assert.equal(visible.counts,undefined);
    assert.equal(visible.ballots,undefined);
    for (const result of [snapshot(config,votes,true),snapshot({...config,partial:true},votes)]) {
      assert.deepEqual(result.counts,[1,1,0]);
      assert.deepEqual(result.ballots,privacy==="public"?votes:undefined);
    }
  }
});
