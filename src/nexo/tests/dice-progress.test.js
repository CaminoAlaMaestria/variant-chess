import test from "node:test";
import assert from "node:assert/strict";
import { initial, rollDice, applyMove, legalMoves, rewindDice, pgn } from "../rules.js";
import { availableDiceFaces, randomDiceFace, diceVersion, diceProgressProblem } from "../dice-progress.js";
import { validSessionGame, readSession, SESSION_KEY } from "../session.js";

function position(n, color = "w") {
  const s = initial("azar");
  s.diceFullmove = n; s.turn = color; s.dice.roller = color;
  const f = s.fen.split(" "); f[1] = color; f[5] = String(n); s.fen = f.join(" ");
  return s;
}
for (const [n, count] of [[1,6],[24,6],[25,5],[29,5],[30,4],[34,4],[35,3],[100,3]]) {
  for (const color of ["w", "b"]) test(`fullmove ${n} ${color}: exactly ${count} eligible faces`, () => {
    const s = position(n, color);
    assert.deepEqual(availableDiceFaces(s), Array.from({length:count},(_,i)=>i+1));
    for (let face=1;face<=6;face++) {
      if (face<=count) assert.equal(rollDice(s,face).dice.face,face);
      else assert.throws(()=>rollDice(s,face),/válida/);
    }
  });
}
test("black face 2 completes one principal turn, not two moves",()=>{
  let s=rollDice(position(24,"b"),2);
  s=applyMove(s,"e7e5"); assert.equal(s.diceFullmove,24); assert.equal(s.dice.phase,"move");
  s=applyMove(s,"g8f6"); assert.equal(s.diceFullmove,25); assert.equal(s.turn,"w");
  assert.equal(s.fen.split(" ")[5],"25"); assert.throws(()=>rollDice(s,6));
});
test("white 3 then forced black reply still permits black 6 in fullmove 24",()=>{
  let s=applyMove(rollDice(position(24),3),"e2e4");
  assert.equal(s.diceFullmove,24);assert.throws(()=>rollDice(s,1));
  s=applyMove(s,"e7e5");assert.equal(s.diceFullmove,24);assert.equal(s.turn,"b");
  s=applyMove(rollDice(s,6),"@a2");assert.equal(s.diceFullmove,25);assert.equal(s.turn,"w");
});
test("black 3 completes after white forced reply, then white rolls at 25",()=>{
  let s=applyMove(rollDice(position(24,"b"),3),"e7e5");assert.equal(s.diceFullmove,24);
  s=applyMove(s,"e2e4");assert.equal(s.diceFullmove,25);assert.equal(s.turn,"w");assert.throws(()=>rollDice(s,6));
});
test("black extraction completes exactly one principal turn",()=>{
  const s=applyMove(rollDice(position(24,"b"),6),"@a2");assert.equal(s.diceFullmove,25);assert.equal(s.history[0].diceFullmoveBefore,24);assert.equal(s.history[0].diceFullmoveAfter,25);
});
test("white extraction does not complete the pair",()=>{
  const s=applyMove(rollDice(position(24),6),"@a7");assert.equal(s.diceFullmove,24);assert.equal(s.turn,"b");
});
test("impossible bishop/knight fallback completes black turn once",()=>{
  let s=position(29,"b");s.fen="4k3/7r/8/8/8/8/R7/4K3 b - - 0 29";
  s=rollDice(s,4);assert.ok(s.dice.fallback);s=applyMove(s,"h7h6");assert.equal(s.diceFullmove,30);
});
test("sampler is uniform on deterministic equal buckets and rejects biased tail",()=>{
  for(const n of [1,25,30,35]){
    const s=position(n),faces=availableDiceFaces(s);
    assert.deepEqual(faces.map((_,i)=>randomDiceFace(s,()=>i)),faces);
    assert.deepEqual(faces.map((_,i)=>randomDiceFace(s,()=>faces.length+i)),faces);
  }
  let draws=0;assert.equal(randomDiceFace(position(25),()=>++draws===1?4294967295:0),1);assert.equal(draws,2);
  assert.throws(()=>randomDiceFace(position(35),()=>-1));
});
test("legacy absent/v1 remains six-faced and undo remains legacy",()=>{
  let s=initial("azar");delete s.diceRulesVersion;delete s.diceFullmove;
  s=applyMove(rollDice(s,1),"e2e4");s=applyMove(rollDice(s,1),"e7e5");
  assert.equal(diceVersion(s),1);assert.deepEqual(availableDiceFaces(s),[1,2,3,4,5,6]);
  assert.equal(diceVersion(rewindDice(s,1)),1);
  s.diceRulesVersion=1;assert.equal(availableDiceFaces(s).length,6);
});
test("unknown versions, malformed counters and forged accepted faces fail closed",()=>{
  for(const n of [0,-1,1.5,"25",null,undefined]){const s=position(1);s.diceFullmove=n;assert.ok(diceProgressProblem(s));assert.throws(()=>rollDice(s,1));}
  const s=position(1);s.diceRulesVersion=99;assert.throws(()=>rollDice(s,1));assert.equal(validSessionGame(s),false);
  const q=rollDice(position(24),6);q.diceFullmove=25;assert.ok(diceProgressProblem(q));assert.throws(()=>legalMoves(q));
});
test("save/reload during face 2 or forced reply retains the accepted roll",()=>{
  for(const face of [2,3]){
    const s=applyMove(rollDice(initial("azar"),face),"e2e4");assert.equal(validSessionGame(s),true);
    const data=JSON.stringify({game:s,started:true});const loaded=readSession({getItem:k=>k===SESSION_KEY?data:null});
    assert.equal(loaded.recoveryRequired,false);assert.deepEqual(loaded.session.game,JSON.parse(JSON.stringify(s)));assert.throws(()=>rollDice(loaded.session.game,1));
  }
});
test("v2 full replay validates history and rejects a silently changed counter",()=>{
  let s=applyMove(rollDice(initial("azar"),1),"e2e4");s=applyMove(rollDice(s,1),"e7e5");
  assert.equal(validSessionGame(s),true);assert.equal(validSessionGame({...s,diceFullmove:25}),false);
  const corrupt=JSON.parse(JSON.stringify(s));corrupt.history[0].diceFullmoveBefore=9;assert.equal(validSessionGame(corrupt),false);
  const loaded=readSession({getItem:()=>JSON.stringify({game:corrupt})});assert.equal(loaded.recoveryRequired,true);assert.ok(loaded.raw);
  assert.match(pgn(s),/DiceRulesVersion "2"/);assert.match(pgn(s),/Jugada completa 1/);
});
test("deterministic legal games reach thresholds; rewind and JSON retain counters",()=>{
  let sample=null;
  for(let seed=1;seed<30&&!sample;seed++){
    let x=seed,s=initial("azar");const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x;};
    for(let ply=0;ply<250&&!s.result;ply++){
      if(s.dice.phase==="roll")s=rollDice(s,1); // exercises a full real history across all thresholds
      const moves=legalMoves(s);s=applyMove(s,moves[rand()%moves.length]);
      if(s.diceFullmove>=36&&!s.result){sample=s;break;}
    }
  }
  assert.ok(sample,"expected a non-terminal legal sample after fullmove 35");
  assert.equal(validSessionGame(JSON.parse(JSON.stringify(sample))),true);
  for(const threshold of [25,30,35]){
    const index=sample.history.findIndex(h=>h.diceFullmoveAfter===threshold);
    const before=rewindDice(sample,index);const at=rewindDice(sample,index+1);
    assert.equal(before.diceFullmove,threshold-1);assert.equal(at.diceFullmove,threshold);
    assert.equal(validSessionGame(before),true);assert.equal(validSessionGame(at),true);
    assert.deepEqual(availableDiceFaces(at),availableDiceFaces(position(threshold)));
  }
});
