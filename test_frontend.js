'use strict';
// Run with node test_frontend.js. Tests the UI state and voice workflow with browser API doubles.
const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Element{
 constructor(){this.children=[];this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.dataset={};this.classes=new Set();this.classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k)};}
 append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}
 setAttribute(k,v){this[k]=v;}focus(){}scrollIntoView(){}
 querySelector(k){const key=k==='.speaking'?'.active':k;return this[key] ||= new Element();}
 reportValidity(){return true;}
}
const ids=new Map(),$=k=>{if(!ids.has(k))ids.set(k,new Element());return ids.get(k);};
$('mode').value='offline';$('lang').value='hi-IN';$('stage').hidden=true;
const requested=[],roles=['customer','builder','developer'];
const criteria=[...roles,...roles].map((role,i)=>({id:'c'+i,title:'Check '+i,role,focus:'Collect evidence'}));
let activeSpeak,lastMic,weakAnswers=false;
const panelTurns=[
 {phase:'opening',role:'customer',score:2,text:'Who would switch?'},
 {phase:'opening',role:'builder',score:5,text:'A small pilot is feasible.'},
 {phase:'opening',role:'developer',score:4,text:'Test outside first.'},
 {phase:'challenge',role:'customer',target:'builder',text:'Cost will not establish demand.'},
 {phase:'reply',role:'builder',target:'customer',text:'Track repeat use.'},
 {phase:'verdict',role:'chair',decision:'validate',text:'Collect adoption evidence.',next_test:'Measure repeat use.'}
];
const initialDebate={id:'debate-id',idea:'Idea for test',checks:{contribution:'30'},
 assumptions:{currency:'INR',price:'50'},sources:[],search_status:'Skipped',turns:[],complete:false};
class FakeMic{constructor(){lastMic=this;}start(){this.onstart();}abort(){}stop(){this.onend();}}
class Utterance{constructor(text){this.text=text;}}
const window={speechSynthesis:{getVoices:()=>[{lang:'hi-IN',localService:true}],speak:u=>{activeSpeak=u;u.onstart();},cancel(){}},SpeechSynthesisUtterance:Utterance,SpeechRecognition:FakeMic};
const env={document:{getElementById:$,createElement:()=>new Element()},window,SpeechSynthesisUtterance:Utterance,setInterval:()=>1,clearInterval(){},URL,Blob,setTimeout,
 fetch:async(path,options)=>{
  const b=options?.body?JSON.parse(options.body):null;requested.push({path,b});
  const data=path.endsWith('status')?{available:true,models:['qwen2.5-coder:7b']}:path.endsWith('rubric')?{criteria,max_score:12}:
  path.endsWith('debate/start')?initialDebate:path.endsWith('debate/step')?
  {...initialDebate,turns:panelTurns.slice(0,b.step+1),complete:b.step===5}:
  path.endsWith('sessions')?(b?{id:'saved-session'}:{sessions:[]}):
  path.endsWith('closing')?{role:['customer','builder','developer','chair'][b.closing.length],text:'Check a real pilot.'}:
  path.endsWith('provider-test')?{available:true,message:'Model checked'}:path.endsWith('assess')?{criterion:b.criterion,score:weakAnswers||b.history.at(-1).answer==='Evidence one'?1:2,reason:'Test answer',evidence:b.history.at(-1).answer}:
  {question:b.force_followup?'Follow up on '+b.history.at(-1).answer+'?':'What is your evidence?'};
  return {ok:true,json:async()=>data};
 }};
const drain=()=>new Promise(r=>setImmediate(r));
(async()=>{
 vm.runInNewContext(readFileSync('app.js','utf8'),env);await drain();
 assert.equal($('connection').textContent,'Ollama available');
 $('mode').value='api';$('mode').onchange();assert.equal($('key-wrap').hidden,false);assert.equal($('model-wrap').hidden,true);
 $('api-key').value='mock-key-not-real';$('api-model').value='mock-model';
 await $('test-connection').onclick();assert.equal($('provider-result').textContent,'Model checked');
 $('idea').value='Idea for test';$('voice').checked=true;$('auto-voice').checked=true;
 await $('setup-form').onsubmit({preventDefault(){},currentTarget:$('setup-form')});await drain();
 assert.equal($('question').textContent,'What is your evidence?');assert.equal(activeSpeak.lang,'hi-IN');assert.match($('panel').innerHTML,/data-avatar/);const visual=$('panel').querySelector('.active');assert.equal(visual.classes.has('speaking'),true);activeSpeak.onend();assert.equal(visual.classes.has('speaking'),false);assert.equal(visual.dataset.mouth,undefined);assert.equal(lastMic.lang,'hi-IN');
 lastMic.onresult({results:[[{transcript:'Evidence one'}]]});lastMic.onend();
 assert.equal($('answer').value,'Evidence one');
 assert.equal(requested.filter(x=>x.path.endsWith('assess')).length,0);
 $('answer-form').onsubmit({preventDefault(){}});await drain();
 assert.equal($('question').textContent,'Follow up on Evidence one?');assert.equal(requested.at(-1).b.force_followup,true);
 $('answer').value='Evidence two';$('answer-form').onsubmit({preventDefault(){}});await drain();
 assert.equal(requested.at(-1).b.role,'builder');
 $('finish').onclick();assert.equal($('scorecard').hidden,false);assert.equal($('role-chart').children.length,3);assert.equal($('report-transcript').children.length,3);
 await $('run-closing').onclick();await drain();
 assert.deepEqual(requested.filter(x=>x.path.endsWith('closing')).map(x=>x.b.closing.length),[0,1,2,3]);
 assert.equal($('verdict').textContent,'Check a real pilot.');
 assert.equal(requested.filter(x=>x.path.endsWith('sessions')&&x.b).some(x=>x.b.closing.length===4),true);
 assert.equal(requested.filter(x=>x.path.endsWith('sessions')&&x.b).some(x=>Object.hasOwn(x.b,'api_key')),false);
 assert.equal($('score-value').textContent,'2 / 12');assert.equal(JSON.stringify($('report-transcript')).includes('mock-key'),false);
 $('reset').onclick();assert.equal($('api-key').value,'');
 weakAnswers=true;$('mode').value='offline';$('voice').checked=false;
 await $('setup-form').onsubmit({preventDefault(){},currentTarget:$('setup-form')});await drain();
 for(let i=0;i<12;i++){
  assert.equal($('submit-answer').disabled,false);
  $('answer').value='Incomplete';$('answer-form').onsubmit({preventDefault(){}});await drain();
 }
 assert.equal($('scorecard').hidden,false);
 assert.equal($('report-transcript').children.length,12);
 assert.equal(requested.filter(x=>x.path.endsWith('assess')&&x.b.mode==='offline').at(-1).b.criterion,'c5');
 $('reset').onclick();
 $('mode').value='ollama';$('model').value='qwen2.5-coder:7b';$('debate-currency').value='INR';
 await $('start-debate').onclick();await drain();
 assert.equal($('debate-room').hidden,false);
 assert.deepEqual(requested.filter(x=>x.path.endsWith('debate/step')).map(x=>x.b.step),[0,1,2,3,4,5]);
 assert.equal($('debate-turns').children.length,5);
 assert.equal($('debate-decision').textContent,'Gather more evidence');
 assert.equal($('debate-next-test').textContent,'Measure repeat use.');
 $('debate-turns').children[0].children.at(-1).onclick();
 assert.equal(activeSpeak.text,'Who would switch?');
 $('debate-back').onclick();
 assert.equal($('debate-room').hidden,true);
 console.log('Pass: interview, voice workflow, scorecards, six-turn debate, and Chair verdict.');
})().catch(e=>{console.error(e);process.exitCode=1});
