import test from "node:test";
import assert from "node:assert/strict";
import { initial, applyMove, boardFromFen, index } from "../rules.js";
import {
  freshVolcano, eruptionEveryForLevel, configureVolcanoForLevel,
  eruptsAfter, movesUntilEruption, applyVolcanoAction, meltCandidates,
  rewindVolcano, volcanoProblem,
} from "../volcano.js";
import { validSessionGame, readSession } from "../session.js";

const moves = ["g1f3", "g8f6", "b1c3", "b8c6", "f3g1", "f6g8", "c3b1", "c6b8"];
function playTo(ply, every) {
  let s = initial("volcan");
  s.volcano = freshVolcano(every);
  for (let i = 0; i < ply; i++) {
    const square = (i + 1) % every === 0
      ? meltCandidates(s).find(q => !boardFromFen(s.fen)[index(q)]) : null;
    s = applyVolcanoAction(s, moves[i % moves.length], false, square);
  }
  return s;
}

test("new default is five individual moves, not five fullmove pairs", () => {
  const s = initial("volcan");
  assert.equal(s.volcano.every, 5);
  assert.equal(freshVolcano().every, 5);
  assert.equal(movesUntilEruption(0, s.volcano.every), 5);
  assert.equal(eruptsAfter(4, s.volcano.every), true);
});
for (const [level, every] of [[1,5], [2,5], [3,4], [4,3]]) {
  test(`level ${level}: automatic interval ${every}`, () => {
    assert.equal(eruptionEveryForLevel(level), every);
    const g = configureVolcanoForLevel(initial("volcan"), level, "bot");
    assert.equal(g.volcano.every, every);
    assert.equal(validSessionGame(g), true);
    assert.equal(configureVolcanoForLevel(g, level, "bot"), g);
    for (let i=0;i<15;i++) {
      assert.equal(eruptsAfter(i, every), (i+1)%every===0);
      assert.equal(movesUntilEruption(i, every), every-i%every);
    }
  });
  test(`level ${level}: real actions erupt exactly at multiples of ${every}`, () => {
    const s = playTo(15, every);
    assert.equal(s.volcano.eruptions, Math.floor(15/every));
    s.history.forEach((h,i) => assert.equal(!!h.eruption, (i+1)%every===0));
    assert.equal(validSessionGame(s), true);
    for (const n of [every-1,every,every+1,15]) {
      const r = rewindVolcano(s,n);
      assert.equal(r.volcano.every, every);
      assert.equal(r.volcano.eruptions, Math.floor(n/every));
      assert.deepEqual(r.volcano, s.history[n-1].volcanoAfter);
      assert.equal(validSessionGame(r), true);
    }
    const loaded = readSession({getItem:()=>JSON.stringify({game:s,level,mode:"bot",started:true})});
    assert.equal(loaded.recoveryRequired,false);
    assert.deepEqual(loaded.session.game, JSON.parse(JSON.stringify(s)));
  });
}
test("local mode uses five even if the previous bot level was four", () => {
  for(const level of [1,2,3,4]) assert.equal(eruptionEveryForLevel(level,"local"),5);
  const s=configureVolcanoForLevel(initial("volcan"),4,"bot");
  assert.equal(configureVolcanoForLevel(s,4,"local").volcano.every,5);
});
test("switching difficulty before start updates frequency without touching terrain version", () => {
  let s=initial("volcan");
  for(const [level, every] of [[4,3],[3,4],[2,5],[1,5]]) {
    s=configureVolcanoForLevel(s,level,"bot");
    assert.equal(s.volcano.every,every);assert.equal(s.volcano.rulesVersion,2);
    assert.equal(s.turnIndex,0);assert.equal(s.history.length,0);assert.equal(s.result,null);
  }
});
test("saved games and finished results never change interval when level changes", () => {
  const g=playTo(4,3);
  assert.equal(configureVolcanoForLevel(g,2,"bot"),g);
  const start=initial("volcan");start.volcano=freshVolcano(3);
  assert.equal(configureVolcanoForLevel(start,2,"bot",true),start);
  const ended={...start,result:{winner:null,reason:"Tablas acordadas."}};
  assert.equal(configureVolcanoForLevel(ended,2,"bot"),ended);
  for(const variant of ["comecome","correlativo","azar","renacer","mojado"]){
    const s=initial(variant);assert.equal(configureVolcanoForLevel(s,4,"bot"),s);
  }
});
test("old saves without every retain three, also after rewind", () => {
  let s=initial("volcan");delete s.volcano.every;delete s.volcano.rulesVersion;
  s=applyMove(s,"e2e4");s=applyMove(s,"e7e5");
  assert.equal(movesUntilEruption(s.turnIndex,s.volcano.every),1);
  s=applyVolcanoAction(s,"g1f3",false,"a4");
  assert.equal(s.volcano.eruptions,1);assert.equal(validSessionGame(s),true);
  const r=rewindVolcano(s,3);
  assert.equal(r.volcano.eruptions,1);assert.equal(r.volcano.rulesVersion,undefined);
  assert.deepEqual(r.volcano.melted,s.volcano.melted);
  assert.equal(r.fen,s.fen);
});
test("only supported explicit intervals can be loaded; invalid raw data is preserved", () => {
  for(const value of [0,1,2,6,3.5,"4",null]){
    const s=initial("volcan");s.volcano.every=value;
    assert.ok(volcanoProblem(s.volcano));assert.equal(validSessionGame(s),false);
    const raw=JSON.stringify({game:s});const r=readSession({getItem:()=>raw});
    assert.equal(r.recoveryRequired,true);assert.equal(r.raw,raw);
  }
});
