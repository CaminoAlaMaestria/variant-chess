import test from "node:test";
import assert from "node:assert/strict";
import { isKairoWin, recruitKairo, recruitNyx, loadCampaign, saveCampaign, CAMPAIGN_KEY } from "../campaign.js";
const base={prevResult:null,result:{winner:"w",reason:"Jaque mate."},mode:"bot",variant:"correlativo",human:"w",started:true,isAnalysis:false,historyLength:6};
const mem=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test("KAIRO: live win with either human color qualifies",()=>{
 assert.equal(isKairoWin(base),true);assert.equal(isKairoWin({...base,human:"b",result:{winner:"b"}}),true);
});
for(const [label,changes] of Object.entries({draw:{result:{winner:null}},loss:{result:{winner:"b"}},local:{mode:"local"},otherVariant:{variant:"azar"},notStarted:{started:false},noMoves:{historyLength:0},analysis:{isAnalysis:true},imported:{imported:true},alreadyFinished:{prevResult:{winner:"w"}},invalidHuman:{human:"x",result:{winner:"x"}}})){
 test(`KAIRO: no reward for ${label}`,()=>assert.equal(isKairoWin({...base,...changes}),false));
}
test("KAIRO recruitment is persistent, independent of NYX and idempotent",()=>{
 const store=mem();store.setItem("nexo-session-v1","saved-game");
 const c=recruitNyx(loadCampaign(store)).campaign;const first=recruitKairo(c);assert.equal(first.granted,true);
 assert.equal(saveCampaign(store,first.campaign),true);assert.deepEqual(loadCampaign(store).seals,["nyx","kairo"]);
 assert.deepEqual(loadCampaign(store).crew,["nyx","kairo"]);assert.equal(recruitKairo(loadCampaign(store)).granted,false);
 assert.equal(store.getItem("nexo-session-v1"),"saved-game");assert.ok(store.getItem(CAMPAIGN_KEY));
});
test("KAIRO can be recruited in free play without changing access to other variants",()=>{
 assert.deepEqual(recruitKairo(loadCampaign(mem())).campaign.seals,["kairo"]);
});
test("saving does not report success for different campaign content with the same length",()=>{
 const store={setItem(){},getItem:()=>JSON.stringify({version:1,seals:["nyx"],crew:["nyx"]})};
 assert.equal(saveCampaign(store,{version:1,seals:["kairo"],crew:["kairo"]}),false);
});
