'use strict';
const $=id=>document.getElementById(id);
const roles=[
 {id:'customer',name:'Maya',title:'Customer',tag:'Users & needs',pitch:1.14,rate:1.02},
 {id:'builder',name:'Leah',title:'Builder',tag:'Build & test',pitch:1.0,rate:1.09},
 {id:'developer',name:'Arjun',title:'Developer',tag:'Code & reliability',pitch:.82,rate:.94}
];
const demo='A tool for online shoppers that summarizes product reviews and flags repeated complaints before they buy.';
const clock=20;
let maxQuestions=12, maxPerCriterion=3;
const closingRoles=['customer','builder','developer','chair'];
let asked=new Map(), questionCount=0, closing=[], sessionRecord={}, savedView=false;
let saveQueue=Promise.resolve();
let savedLoad=0;
let debateRun=null, debateReadOnly=false, debateWorking=false, debateStarted=0;
const debateFields=['price','variable_cost','monthly_fixed_cost','target_buyers','units_per_buyer'];
const debateDecisions={
 pilot:'Ready for a small pilot',
 validate:'Gather more evidence',
 revise:'Revise the pitch'
};
const debatePhases={opening:'Opening assessment',challenge:'Challenge',reply:'Reply'};
let idea='',history=[],current='',step=0,mode='',model='',generation=0,timer=0,deadline=0;
let reviewLang='en-IN',apiKey='',recognition=null,micSerial=0,voiceSerial=0;
let pending=null,criteria=[],maxScore=12,reviewBy=new Map(),attemptsBy=new Map(),parked=new Set(),finished=false,revisit=false;
const stage=$('stage'),answer=$('answer'),submit=$('submit-answer');
const speaker=()=>criteria[step]?.role;
const criterion=()=>criteria[step];
const getRole=id=>roles.find(r=>r.id===id);
function paint(active=false,thinking=false,done=false,activeRole=speaker()){
 $('panel').innerHTML=roles.map(r=>'<article class="person '+r.id+((active&&activeRole===r.id)?' active':'')+'"><div class="tag">'+r.title.toUpperCase()+'<span class="status">'+(done?'DONE':active?(activeRole===r.id?(thinking?'THINKING':'ASKING'):'LISTENING'):'READY')+'</span></div><div class="character-stage"><canvas class="avatar" data-avatar="'+r.id+'" width="320" height="224" aria-hidden="true"></canvas></div><div class="name">'+r.name+'<small>'+r.tag+'</small></div></article>').join('');
 window.RapidPanel?.mount($('panel'));
}
let voiceJob=null, audioContext=null;
function stopVoice(){
 const serial=++voiceSerial;
 if(voiceJob){voiceJob();voiceJob=null;}
 $('panel').querySelector('.speaking')?.classList.remove('speaking');
 window.RapidPanel?.setVoiceLevel(null);
 window.speechSynthesis?.cancel();
 return serial;
}
function stopMic(){
 micSerial++;if(recognition){const r=recognition;recognition=null;try{r.abort();}catch{}}
 $('mic').textContent='Speak answer';
}
function listen(){
 if(!current||answer.disabled)return;
 if(recognition){recognition.stop();return;}
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R){$('mic-status').textContent='Speech input is unavailable here. Try a supported browser or type your answer.';return;}
 stopVoice();
 const serial=++micSerial,r=new R();recognition=r;r.lang=reviewLang;r.continuous=false;r.interimResults=false;
 r.onstart=()=>{if(serial===micSerial){$('mic').textContent='Stop listening';$('mic-status').textContent='Listening…';}};
 r.onresult=e=>{if(serial!==micSerial)return;const t=Array.from(e.results).map(x=>x[0].transcript).join(' ');answer.value=(answer.value.trim()+' '+t).trim().slice(0,1200);$('mic-status').textContent='Check the transcript, then press Send answer.';answer.focus();};
 r.onerror=e=>{if(serial===micSerial)$('mic-status').textContent='Microphone or browser speech service: '+e.error+'. You can still type.';};
 r.onend=()=>{if(serial===micSerial){recognition=null;$('mic').textContent='Speak answer';if($('mic-status').textContent==='Listening…')$('mic-status').textContent='No speech captured. Try again or type.';}};
 try{r.start();}catch{$('mic-status').textContent='Could not start the microphone. Type your answer or try again.';stopMic();}
}
const voiceStatus=()=>$(debateRun?'debate-voice-status':'mic-status');
function systemVoice(text,role,serial,begin,complete){
 const synth=window.speechSynthesis;
 if(!synth||!window.SpeechSynthesisUtterance){
  voiceStatus().textContent='Speech playback is unavailable in this browser.';
  return;
 }
 const locale=reviewLang.split('-')[0];
 const matching=synth.getVoices().filter(v=>v.lang.toLowerCase().split('-')[0]===locale);
 const local=matching.filter(v=>v.localService);
 if(!local.length){
  voiceStatus().textContent='No installed voice for this language. Install a system voice or select Natural voices.';
  return;
 }
 const index=roles.indexOf(role);
 const utterance=new window.SpeechSynthesisUtterance(text);
 utterance.lang=reviewLang;
 utterance.voice=local[index%local.length];
 utterance.pitch=role.pitch;
 utterance.rate=role.rate;
 utterance.onstart=()=>{if(serial===voiceSerial)begin();};
 utterance.onend=complete;
 utterance.onerror=()=>{
  if(serial!==voiceSerial)return;
  stopVoice();
  voiceStatus().textContent='Could not play the system voice. Try playback again.';
 };
 synth.speak(utterance);
}

async function neuralVoice(text,role,serial,begin,complete){
 const request=new AbortController();
 voiceJob=()=>request.abort();
 const response=await fetch('/api/voice',{
  method:'POST',headers:{'Content-Type':'application/json'},signal:request.signal,
  body:JSON.stringify({text,role:role.id,language:reviewLang,api_key:apiKey})
 });
 if(!response.ok){
  const error=await response.json();
  throw Error(error.error||'Natural voice request failed.');
 }
 const sound=await response.blob();
 if(serial!==voiceSerial)return;
 const url=URL.createObjectURL(sound);
 const audio=new Audio(url);
 let source, analyser;
 voiceJob=()=>{
  audio.onplaying=audio.onended=audio.onerror=null;
  audio.pause();
  audio.removeAttribute('src');
  URL.revokeObjectURL(url);
  source?.disconnect();
  analyser?.disconnect();
 };
 if(audioContext?.state==='running'){
  source=audioContext.createMediaElementSource(audio);
  analyser=audioContext.createAnalyser();
  analyser.fftSize=256;
  source.connect(analyser);
  analyser.connect(audioContext.destination);
  const samples=new Float32Array(analyser.fftSize);
  window.RapidPanel?.setVoiceLevel(()=>{
   analyser.getFloatTimeDomainData(samples);
   let square=0;
   for(const sample of samples)square+=sample*sample;
   return Math.min(1, Math.sqrt(square/samples.length)*8);
  });
 }
 audio.onplaying=begin;
 audio.onended=complete;
 audio.onerror=()=>{
  if(serial!==voiceSerial)return;
  stopVoice();
  voiceStatus().textContent='Could not play the generated voice. Try playback again.';
 };
 await audio.play();
}

function unlockAudio(){
 if($('voice-engine').value!=='neural'||!window.AudioContext)return;
 try{
  audioContext??=new window.AudioContext();
  audioContext.resume().catch(()=>{});
 }catch{/* Playback still works without a meter. */}
}

function speak(text,{manual=false,auto=false,roleId=speaker()}={}){
 if(!manual&&!$('voice').checked&&!auto)return;
 const role=getRole(roleId);
 if(!role)return;
 stopMic();
 const serial=stopVoice();
 const visual=$('panel').querySelector('.active');
 const begin=()=>{if(serial===voiceSerial)visual?.classList.add('speaking');};
 const complete=()=>{
  if(serial!==voiceSerial)return;
  stopVoice();
  if(auto&&$('auto-voice').checked&&current===text)listen();
 };
 if($('voice-engine').value==='neural'){
  neuralVoice(text,role,serial,begin,complete).catch(error=>{
   if(serial!==voiceSerial)return;
   stopVoice();
   voiceStatus().textContent=error.message+' Select System voices to continue without the API.';
  });
  return;
 }
 systemVoice(text,role,serial,begin,complete);
}
function note(msg){$('notice').textContent=msg;$('notice').hidden=!msg;}
function timerStop(){clearInterval(timer);timer=0;$('timer').classList.remove('hot');$('timer').textContent='00:20';}
function timerStart(){timerStop();deadline=Date.now()+clock*1000;timer=setInterval(()=>{const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('timer').textContent='00:'+String(left).padStart(2,'0');if(left===0){$('timer').textContent='Take your time';$('timer').classList.add('hot');clearInterval(timer);}},180);}
function lock(work){answer.disabled=work;submit.disabled=work;$('skip').disabled=work;$('mic').disabled=work;$('replay').disabled=work;}
function renderHistory(){
 const list=$('history');list.replaceChildren();$('transcript-empty').hidden=history.length>0;$('save').disabled=history.length===0;
 for(const x of history){const item=document.createElement('li'),lab=document.createElement('small'),q=document.createElement('strong'),a=document.createElement('p');
 lab.textContent=(getRole(x.role)?.title??x.role)+' · '+x.title;q.textContent=x.question;a.textContent=x.answer;item.append(lab,q,a);list.append(item);}
}
async function jsonRequest(path,body){
 const res=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const data=await res.json();
 if(!res.ok){
  const error=new Error(data.error||'Could not complete this step.');
  error.status=res.status;
  throw error;
 }
 return data;
}
function payload(){
 return {idea,role:speaker(),criterion:criterion().id,history:history.filter(x=>!x.parked).slice(-12).map(({role,criterion,question,answer})=>({role,criterion,question,answer})),mode,model,language:reviewLang,...(mode==='api'?{api_key:apiKey}:{})};
}
function showQuestion(q,follow=false){
 const c=criterion();
 questionCount++;
 asked.set(c.id,(asked.get(c.id)||0)+1);
 timerStop();current=q;$('question').textContent=q;answer.value='';paint(true,false);lock(false);
 $('round').textContent=(follow?'FOLLOW-UP':'CRITERION '+String(step+1).padStart(2,'0')+' / '+String(criteria.length).padStart(2,'0'))+' · '+c.title.toUpperCase();
 timerStart();$('mic-status').textContent='';speak(q,{auto:$('auto-voice').checked});answer.focus();
}
function waiting(label,retry){
 timerStop();stopMic();stopVoice();lock(true);note('');$('retry').hidden=true;$('retry').onclick=retry;$('question').textContent=label;paint(true,true);
}
function errorMessage(e){
 $('question').textContent=pending?'The answer hasn’t been assessed yet.':'The panel could not get a question.';
 note(e.message+' You can retry or finish with any gaps marked.');$('retry').hidden=false;paint();
}
function canAsk(c, follow=false, reserve=0){
 return questionCount+reserve<maxQuestions && (asked.get(c.id)||0)<(follow?maxPerCriterion:1);
}
async function nextQuestion(force=false){
 if(!canAsk(criterion(),force,force&&!revisit?criteria.length-step-1:0)){advance();return;}
 const token=++generation; current='';
 $('round').textContent='CRITERION '+String(step+1).padStart(2,'0')+' / '+String(criteria.length).padStart(2,'0')+' · '+criterion().title.toUpperCase();
 waiting(getRole(speaker()).name+' is preparing a question…',()=>nextQuestion(force));
 try{
  const result=await jsonRequest('/api/question',{...payload(),force_followup:force});if(token!==generation)return;
  if(typeof result.question!=='string'||!result.question.trim())throw Error('No usable question was returned.');
  showQuestion(force?followupQuestion(criterion(),result.question,attemptsBy.get(criterion().id)||1):result.question,force);
 }catch(e){if(token===generation)errorMessage(e);}
}
function advance(){
 if(revisit){finish();return;}
 step++;
 if(step>=criteria.length){finish();return;}
 nextQuestion();
}
function followupQuestion(c,proposed,n){
 const past=history.filter(x=>x.criterion===c.id).map(x=>x.question.toLowerCase().trim());
 const translated={
  'hi-IN':['पिछले जवाब में कौन सी बात अभी साबित करनी बाकी है?','इस हफ्ते आप कौन सा छोटा परीक्षण करेंगे?','किस नतीजे से आप अपना फैसला बदलेंगे?','इस जवाब को जाँचने के लिए आप कौन सा उदाहरण देंगे?'],
  'te-IN':['గత సమాధానంలో ఇంకా ఏ అంశానికి ఆధారం కావాలి?','ఈ వారం మీరు ఏ చిన్న పరీక్ష చేస్తారు?','ఏ ఫలితం వస్తే మీ నిర్ణయం మార్చుకుంటారు?','మీ సమాధానాన్ని పరీక్షించడానికి ఏ ఉదాహరణ ఇస్తారు?']
 }[reviewLang];
 if(translated){
  const choices=[proposed,...translated].filter(q=>typeof q==='string'&&q.trim());
  return choices.find(q=>!past.includes(q.toLowerCase().trim()))||
   (reviewLang==='hi-IN'?'सवाल '+(n+1)+': कौन सा नया सबूत जुटा सकते हैं?':'ప్రశ్న '+(n+1)+': మీరు ఏ కొత్త ఆధారాన్ని సేకరించగలరు?');
 }
 const opts=[
  proposed,
  'Can you give one example?',
  'What would you check first?',
  'What result would change your mind?',
  'How will you know it works?',
  'What part is still unclear?'
 ].filter(q=>typeof q==='string'&&q.trim()&&q.trim().split(/\s+/).length<=14&&q.length<=160);
 return opts.find(q=>!past.includes(q.toLowerCase().trim()))||'What else can you check now?';
}
async function assess(){
 const token=++generation;waiting(getRole(speaker()).name+' is checking your answer…',assess);
 try{
  const result=await jsonRequest('/api/assess',payload());if(token!==generation)return;
  const c=criterion(), old=reviewBy.get(c.id), times=(attemptsBy.get(c.id)||0)+1;
  if(result.criterion!==c.id||![0,1,2].includes(result.score))throw Error('No usable assessment was returned.');
  attemptsBy.set(c.id,times);if(!old||result.score>=old.score)reviewBy.set(c.id,result);
  pending=null;
  $('interview-assessment').textContent=c.title+': '+(result.score===2?'covered':result.score===1?'partly answered':'still missing')+' · '+(result.reason||'');
  if(result.score<2&&canAsk(c,true,revisit?0:criteria.length-step-1)){if(mode!=='offline'&&!result.followup){nextQuestion(true);return;}showQuestion(followupQuestion(c,result.followup,times),true);return;}
  if(result.score===2)parked.delete(c.id);
  advance();
 }catch(e){
  if(token!==generation)return;
  if(e.status===400&&pending){
   const invalid=history.pop();
   pending=null;
   current=invalid.question;
   $('question').textContent=current;
   answer.value=invalid.answer;
   renderHistory();
   lock(false);
   paint(true);
   note(e.message);
   answer.focus();
  }else errorMessage(e);
 }
}
function doAnswer(words){
 if(!current||!words||pending)return;
 const c=criterion();
 pending={role:speaker(),criterion:c.id,title:c.title,question:current,answer:words};
 history.push(pending);current='';timerStop();renderHistory();assess();
}
function reset(){
 generation++;savedLoad++;stopMic();stopVoice();timerStop();history=[];step=0;current='';pending=null;reviewBy=new Map();attemptsBy=new Map();parked=new Set();finished=false;revisit=false;apiKey='';$('api-key').value='';renderHistory();note('');paint();
 stage.hidden=true;$('setup').hidden=false;$('answer-form').hidden=false;$('retry').hidden=true;
 answer.hidden=false;submit.hidden=false;$('mic').hidden=false;$('replay').hidden=false;$('skip').hidden=false;$('finish').hidden=false;$('answer-form').querySelector('label').hidden=false;
 $('scorecard').hidden=true;$('interview-assessment').textContent='';$('idea').focus();
 asked=new Map();questionCount=0;closing=[];sessionRecord={};savedView=false;
 debateRun=null;debateReadOnly=false;debateWorking=false;debateStarted++;
 $('debate-room').hidden=true;
 $('start-debate').disabled=false;$('start-interview').disabled=false;
}
function reportRows(){
 return criteria.map(c=>({criterion:c,assessment:reviewBy.get(c.id)||{score:0,reason:parked.has(c.id)?'Parked without enough evidence.':'Not assessed in this session.',evidence:'',followup:''},count:attemptsBy.get(c.id)||0,parked:parked.has(c.id)}));
}
function review(){
 const rows=reportRows(), score=rows.reduce((a,r)=>a+r.assessment.score,0), remaining=rows.filter(o=>o.assessment.score<2);
 const verdict=closing.find(note=>note.role==='chair')?.text||(remaining.length===0?'Ready to discuss a pilot':score>=8?'Promising pitch, important gaps remain':'Needs more validation before a pilot');
 return {rows,score,remaining,verdict,steps:remaining.length?remaining.slice().sort((a,b)=>a.assessment.score-b.assessment.score).slice(0,3).map(o=>o.criterion.title+': '+(o.assessment.followup||o.criterion.focus||o.criterion.description||o.criterion.question)):[
  'Run the smallest pilot you described and document a success metric.',
  'Test your riskiest customer or cost assumption with evidence before expanding.'
 ]};
}
function fillText(tag,value,klass){
 const e=document.createElement(tag);if(klass)e.className=klass;e.textContent=value;return e;
}
function finish(){
 // An unsubmitted question still counts toward the interview budget.
 if(current&&criterion()){
  const c=criterion();
  history.push({role:c.role,criterion:c.id,title:c.title,question:current,answer:'',parked:true});
  if(!reviewBy.has(c.id))parked.add(c.id);
  renderHistory();
 }
 generation++;stopMic();stopVoice();timerStop();current='';finished=true;paint(false,false,true);
 const data=review();$('round').textContent='SESSION COMPLETE';$('timer').textContent=data.rows.filter(r=>r.count).length+' / '+criteria.length+' reviewed';
 $('question').textContent='Your scorecard is ready.';lock(true);note('');$('interview-assessment').textContent='';$('retry').hidden=true;answer.value='';
 answer.hidden=true;submit.hidden=true;$('mic').hidden=true;$('replay').hidden=true;$('skip').hidden=true;$('finish').hidden=true;$('answer-form').querySelector('label').hidden=true;
 $('verdict').textContent=data.verdict;$('score-value').textContent=data.score+' / '+maxScore;
 $('score-method').textContent=(mode==='offline'?'Practice rubric · rule-based feedback, not an AI opinion':'AI rubric · evidence and completeness of the answers')+' · '+(data.rows.length-data.remaining.length)+' fully covered · '+data.remaining.length+' open · '+history.filter(x=>!x.parked).length+' answers';
 const chart=$('role-chart');chart.replaceChildren();
 for(const role of roles){
  const own=data.rows.filter(row=>row.criterion.role===role.id), total=own.length*2, value=own.reduce((sum,row)=>sum+row.assessment.score,0);
  const block=fillText('div','','role-bar'), title=fillText('span',role.title+' · '+value+' / '+total), bar=document.createElement('progress');
  bar.max=total||1;bar.value=value;bar.setAttribute('aria-label',role.title+' score');block.append(title,bar);chart.append(block);
 }
 $('report-transcript').replaceChildren(...history.map(x=>{
  const li=document.createElement('li');li.append(fillText('strong',(getRole(x.role)?.title||x.role)+': '+x.question),fillText('div',x.parked?'Left unanswered.':'You: '+x.answer));return li;
 }));
 const grid=$('criteria-grid');grid.replaceChildren();
 for(const r of data.rows){
   const c=document.createElement('article');c.className='criterion';c.dataset.score=String(r.assessment.score);
   c.append(fillText('div',(getRole(r.criterion.role)?.title??r.criterion.role)+'  ·  '+r.assessment.score+' / 2','small'),
      fillText('h4',r.criterion.title),fillText('p',r.assessment.reason||'No rationale returned.'));
   if(r.assessment.evidence)c.append(fillText('p','From your answer: “'+r.assessment.evidence+'”'));
   if(r.assessment.score<2&&r.assessment.followup)c.append(fillText('p','Still to answer: '+r.assessment.followup));
   if(r.parked)c.append(fillText('p','Parked for now.','small'));
   if(!savedView&&canAsk(r.criterion,true)){
    const btn=fillText('button',r.assessment.score===2?'Dig deeper':'Revisit this point','secondary revise');
    btn.type='button';btn.onclick=()=>reopen(r);c.append(btn);
   }
   grid.append(c);
 }
 $('nextsteps').replaceChildren(...data.steps.map(s=>fillText('li',s)));$('scorecard').hidden=false;
 renderClosing();
 $('save-status').textContent=savedView?'Saved session':'';
 $('retry-save').hidden=true;
 if(!savedView)saveReport();
 $('scorecard').scrollIntoView({block:'start'});
}

function reportPayload(){
 return {
  idea,mode,model,language:reviewLang,history:[...history],closing:[...closing],
  marks:reportRows().map(({assessment,parked})=>({...assessment,parked}))
 };
}

function saveReport(){
 const token=generation;
 const snapshot=reportPayload();
 const record=sessionRecord;
 $('save-status').textContent='Saving report…';
 $('retry-save').hidden=true;
 saveQueue=saveQueue.then(async()=>{
  try{
   const saved=await jsonRequest('/api/sessions',{...snapshot,id:record.id??null});
   record.id=saved.id;
   if(token===generation){
    $('save-status').textContent='Saved on this device.';
   }
   await showSessions();
  }catch(e){
   if(token===generation){
    $('save-status').textContent=e.message;
    $('retry-save').hidden=false;
   }
  }
 });
 return saveQueue;
}

function renderClosing(){
 $('closing-section').hidden=mode==='offline'||(savedView&&!closing.length);
 $('run-closing').hidden=savedView||closing.length===closingRoles.length;
 $('run-closing').disabled=false;
 $('run-closing').textContent=closing.length?'Continue closing discussion':'Start closing discussion';
 $('closing-status').textContent='';
 $('verdict').textContent=review().verdict;
 $('closing-notes').replaceChildren(...closing.map(note=>{
  const li=document.createElement('li');
  li.append(fillText('strong',note.role==='chair'?'Chair verdict':getRole(note.role).title),fillText('p',note.text));
  return li;
 }));
}

async function runClosing(){
 const token=generation;
 while(token===generation&&closing.length<closingRoles.length){
  $('run-closing').disabled=true;
  const role=closingRoles[closing.length];
  $('closing-status').textContent=(getRole(role)?.title||'Chair')+' is preparing a response…';
  try{
   const note=await jsonRequest('/api/closing',{
    ...reportPayload(),...(mode==='api'?{api_key:apiKey}:{})
   });
   if(token!==generation)return;
   if(note.role!==role||typeof note.text!=='string')throw Error('The panel returned an invalid closing note.');
   closing.push(note);
   renderClosing();
   saveReport();
  }catch(e){
   if(token===generation){
    $('run-closing').disabled=false;
    $('closing-status').textContent=e.message;
   }
   return;
  }
 }
}

async function showSessions(){
 try{
  const {sessions}=await jsonRequest('/api/sessions');
  $('session-status').textContent=sessions.length?'Recent scores, newest first. Scores reflect each pitch and review mode.':'Finish a review to see your scores here.';
  $('session-list').replaceChildren(...sessions.map(session=>{
   const li=document.createElement('li');
   const button=fillText('button',session.idea,'secondary');
   button.type='button';
   button.onclick=()=>openSession(session.id);
   const date=new Date(session.created_at).toLocaleString();
   const label={offline:'Practice',ollama:'Local AI',api:'Online AI'}[session.mode];
   const kind=session.kind==='debate'?'Panel Debate':'Interview';
   const summary=fillText('span',date+' · '+kind+' · '+label+' · '+session.score+' / '+session.max_score,'help');
   const bar=document.createElement('progress');
   bar.value=session.score;bar.max=session.max_score;
   bar.setAttribute('aria-label','Session score');
   li.append(button,summary,bar);
   return li;
  }));
 }catch(e){$('session-status').textContent=e.message;}
}

async function loadRubric(){
 if(criteria.length)return;
 const conf=await jsonRequest('/api/rubric');
 if(!Array.isArray(conf.criteria)||conf.criteria.length!==6)throw Error('The readiness rubric hasn’t loaded.');
 criteria=conf.criteria;
 maxScore=conf.max_score;
 maxQuestions=conf.max_questions||12;
 maxPerCriterion=conf.attempts_per_criterion||3;
}

async function openSession(id){
 const load=++savedLoad;
 try{
  await loadRubric();
  const data=await jsonRequest('/api/sessions/'+id);
  if(load!==savedLoad)return;
  reset();
  if(data.kind==='debate'){
   debateRun={...data,complete:data.turns.some(turn=>turn.phase==='verdict')};
   debateReadOnly=true;
   revealDebate();
   return;
  }
  savedView=true;
  idea=data.idea;
  mode=data.mode;
  model=data.model;
  reviewLang=data.language;
  closing=data.closing;
  history=data.history.map(x=>({...x,title:criteria.find(c=>c.id===x.criterion)?.title||'Review'}));
  data.marks.forEach(mark=>{
   reviewBy.set(mark.criterion,mark);
   if(mark.parked)parked.add(mark.criterion);
  });
  for(const turn of history){
   if(!turn.parked)attemptsBy.set(turn.criterion,(attemptsBy.get(turn.criterion)||0)+1);
  }
  renderHistory();
  $('setup').hidden=true;stage.hidden=false;
  $('mode-label').textContent='Saved review · '+idea;
  finish();
 }catch(e){$('session-status').textContent=e.message;}
}
function revealDebate(){
 $('setup').hidden=true;
 $('stage').hidden=true;
 $('scorecard').hidden=true;
 $('debate-room').hidden=false;
 $('debate-voice-status').textContent='';
 renderDebate();
 $('debate-room').scrollIntoView({block:'start'});
}

function renderDebate(){
 const run=debateRun;
 $('debate-pitch').textContent=run.idea;
 $('debate-status').textContent=run.complete?'Debate saved on this device.':
  debateReadOnly?'Saved discussion in progress at the time of capture.':run.turns.length+' / 6 turns complete';
 $('debate-continue').hidden=run.complete||debateReadOnly||debateWorking;
 $('debate-download').hidden=!run.turns.length;
 $('debate-turns').replaceChildren(...run.turns.filter(turn=>turn.role!=='chair').map(turn=>{
  const role=getRole(turn.role);
  const target=turn.target?' → '+getRole(turn.target).name:'';
  const li=document.createElement('li');
  li.append(fillText('strong',role.name+' · '+role.title+target),
   fillText('small',debatePhases[turn.phase]+(turn.score?' · '+turn.score+' / 5':''),'help'),
   fillText('p',turn.text));
  const button=fillText('button','Listen','secondary');
  button.type='button';
  button.setAttribute('aria-label','Listen to '+role.name+"'s "+debatePhases[turn.phase].toLowerCase());
  button.onclick=()=>{
   unlockAudio();
   $('debate-voice-status').textContent='';
   paint(true,false,false,role.id);
   speak(turn.text,{manual:true,roleId:role.id});
  };
  li.append(button);
  return li;
 }));

 const checks=run.checks;
 const money=value=>run.assumptions.currency+' '+value;
 const values=[
  ['Selling price per unit',run.assumptions.price===undefined?null:money(run.assumptions.price)],
  ['Variable cost per unit',run.assumptions.variable_cost===undefined?null:money(run.assumptions.variable_cost)],
  ['Monthly fixed costs',run.assumptions.monthly_fixed_cost===undefined?null:money(run.assumptions.monthly_fixed_cost)],
  ['Target buyers',run.assumptions.target_buyers??null],
  ['Units per buyer per year',run.assumptions.units_per_buyer??null],
  ['Contribution per unit',checks.contribution===undefined?null:money(checks.contribution)],
  ['Contribution margin',checks.margin_percent===undefined?null:checks.margin_percent+'%'],
  ['Break-even units per month',checks.break_even===null?'No positive contribution':checks.break_even??null],
  ['Annual market scenario',checks.annual_market===undefined?null:money(checks.annual_market)]
 ].filter(([,value])=>value!==null);
 $('debate-checks').replaceChildren(...values.flatMap(([title,value])=>[fillText('dt',title),fillText('dd',value)]));
 if(!values.length)$('debate-checks').replaceChildren(fillText('div','Add price, cost, or market inputs in setup to calculate checks.','help'));
 $('debate-source-status').textContent=run.source_query?run.search_status+' · '+run.source_query:'Public source lookup skipped.';
 $('debate-sources').replaceChildren(...run.sources.map(source=>{
  const item=document.createElement('li');
  const link=fillText('a',source.title);
  if(source.url.startsWith('https://en.wikipedia.org/wiki/'))link.href=source.url;
  link.target='_blank';
  link.rel='noopener noreferrer';
  item.append(link,fillText('p',source.excerpt,'help'));
  return item;
 }));
 const chair=run.turns.find(turn=>turn.role==='chair');
 $('debate-verdict').hidden=!chair;
 if(chair){
  $('debate-decision').textContent=debateDecisions[chair.decision];
  $('debate-conclusion').textContent=chair.text;
  $('debate-next-test').textContent=chair.next_test;
 }
}

async function runDebate(){
 if(debateWorking||!debateRun||debateRun.complete||debateReadOnly)return;
 const token=debateStarted;
 debateWorking=true;
 $('debate-continue').hidden=true;
 try{
  while(token===debateStarted&&!debateRun.complete){
   $('debate-status').textContent='Preparing turn '+(debateRun.turns.length+1)+' of 6…';
   const result=await jsonRequest('/api/debate/step',{
    id:debateRun.id,step:debateRun.turns.length,...(mode==='api'?{api_key:apiKey}:{})
   });
   if(token!==debateStarted)return;
   debateRun=result;
   renderDebate();
  }
 }catch(error){
  if(token===debateStarted){
   $('debate-status').textContent=error.message;
   $('debate-continue').hidden=error.status===409||error.status===404;
  }
 }finally{
  if(token===debateStarted){
   debateWorking=false;
   showSessions();
  }
 }
}

$('start-debate').onclick=async()=>{
 const text=$('idea').value.trim();
 const selected=$('mode').value;
 const start=$('start-debate');
 const submitInterview=$('start-interview');
 const error=$('setup-error');
 error.hidden=true;
 if(!text||selected==='offline'){
  error.textContent=!text?'Enter a short pitch.':'Choose Local AI · Ollama or Online AI for a panel debate.';
  error.hidden=false;
  return;
 }
 const token=++debateStarted;
 savedLoad++;
 start.disabled=true;submitInterview.disabled=true;
 try{
  idea=text;mode=selected;reviewLang=$('lang').value;
  model=$(mode==='api'?'api-model':'model').value.trim();
  apiKey=mode==='api'||$('voice-engine').value==='neural'?$('api-key').value.trim():'';
  if((mode==='api'||$('voice-engine').value==='neural')&&!apiKey)throw Error('Enter an OpenAI API key for the selected mode or voice.');
  const initial=await jsonRequest('/api/debate/start',{
   idea,mode,language:reviewLang,model,
   assumptions:{currency:$('debate-currency').value,...Object.fromEntries(debateFields.map(k=>[k,$('debate-'+k).value.trim()]))},
   source_query:$('debate-source').value.trim(),
   ...(mode==='api'?{api_key:apiKey}:{})
  });
  if(token!==debateStarted)return;
  debateRun=initial;
  revealDebate();
  runDebate();
 }catch(cause){
  if(token===debateStarted){
   error.textContent=cause.message;
   error.hidden=false;
  }
 }finally{
  if(token===debateStarted){
   start.disabled=false;submitInterview.disabled=false;
  }
 }
};
$('debate-continue').onclick=runDebate;
$('debate-back').onclick=reset;
$('debate-download').onclick=()=>{
 const run=debateRun;
 const lines=run.turns.map(turn=>{
  const title=turn.role==='chair'?'Chair':getRole(turn.role).title;
  return title+' · '+(debatePhases[turn.phase]||debateDecisions[turn.decision])+'\n'+turn.text+
   (turn.next_test?'\nNext test: '+turn.next_test:'');
 });
 download('rapid-pitch-debate.txt',[run.idea,'','CHECKS FROM YOUR ASSUMPTIONS',
  ...Array.from($('debate-checks').children).map(node=>node.textContent),'','BACKGROUND REFERENCES',run.search_status,
  ...run.sources.map(source=>source.title+' '+source.url),'',...lines].join('\n\n'));
};

$('run-closing').onclick=runClosing;
$('retry-save').onclick=saveReport;
function download(name,body){
 const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.download=name;link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function transcript(){
 return history.map((x,i)=>(i+1)+'. ['+x.title+'] '+x.role+': '+x.question+'\nYou: '+x.answer).join('\n\n');
}
$('example').onclick=()=>{$('idea').value=demo;$('idea').focus();};
function connectionControls(){
 const m=$('mode').value;$('model-wrap').hidden=m!=='ollama';$('api-model-wrap').hidden=m!=='api';$('key-wrap').hidden=m!=='api'&&$('voice-engine').value!=='neural';
 $('test-connection').textContent=m==='api'?'Test OpenAI connection':m==='ollama'?'Test Ollama model':'Check Ollama';
 $('provider-result').textContent='';
}
$('mode').onchange=connectionControls;
$('voice-engine').onchange=connectionControls;
$('test-connection').onclick=async()=>{
 const button=$('test-connection'),out=$('provider-result');button.disabled=true;out.textContent='Checking…';
 try{
  const m=$('mode').value;
  if(m==='offline'){const status=await check();out.textContent=status.available?'Ollama is running. Pick Local AI to test a model.':'Ollama is not running. Practice is still available.';return;}
  const data=await jsonRequest('/api/provider-test',{mode:m,model:$(m==='api'?'api-model':'model').value.trim(),...(m==='api'?{api_key:$('api-key').value.trim()}:{})});
  out.textContent=data.message||('Connection verified: '+data.model);
 }catch(e){out.textContent=e.message;}finally{button.disabled=false;}
};
$('mic').onclick=listen;
$('replay').onclick=()=>{if(current){unlockAudio();speak(current,{manual:true,auto:$('auto-voice').checked});}};
$('setup-form').onsubmit=async e=>{
 e.preventDefault();if(!e.currentTarget.reportValidity())return;unlockAudio();idea=$('idea').value.trim();if(!idea)return;
 const start=e.currentTarget.querySelector('[type="submit"]');start.disabled=true;$('setup-error').hidden=true;
 try{
  await loadRubric();savedLoad++;
  mode=$('mode').value;reviewLang=$('lang').value;
  model=mode==='api'?($('api-model').value.trim()||'gpt-4.1-mini'):($('model').value.trim()||'qwen2.5-coder:7b');
  const needsKey=mode==='api'||$('voice-engine').value==='neural';
  apiKey=needsKey?$('api-key').value.trim():'';if(needsKey&&!apiKey)throw Error('Enter an OpenAI API key for the selected mode or voice.');history=[];step=0;pending=null;reviewBy=new Map();attemptsBy=new Map();parked=new Set();revisit=false;renderHistory();
  $('setup').hidden=true;stage.hidden=false;$('answer-form').hidden=false;$('mode-label').textContent=mode==='offline'?'Practice · preset questions, rule-based feedback':(mode==='api'?'Online OpenAI · ':'Local Ollama · ')+model;
  nextQuestion();
 }catch(err){$('setup-error').textContent=err.message;$('setup-error').hidden=false;}finally{start.disabled=false;}
};
$('answer-form').onsubmit=e=>{e.preventDefault();doAnswer(answer.value.trim());};
$('skip').onclick=()=>{
 if(!current||pending)return;
 const c=criterion();parked.add(c.id);
 history.push({role:speaker(),criterion:c.id,title:c.title,question:current,answer:'Parked this criterion without answering this question.',parked:true});
 current='';renderHistory();$('interview-assessment').textContent=c.title+' was left open on the scorecard.';advance();
};
function reopen(row){
 if(savedView||!canAsk(row.criterion,true))return;
 closing=[];
 generation++;revisit=true;finished=false;pending=null;step=criteria.findIndex(c=>c.id===row.criterion.id);
 $('scorecard').hidden=true;answer.hidden=false;submit.hidden=false;$('mic').hidden=false;$('replay').hidden=false;$('skip').hidden=false;$('finish').hidden=false;$('answer-form').querySelector('label').hidden=false;note('');
 const c=criterion();
 showQuestion(followupQuestion(c,row.assessment.followup,row.count),true);
}

$('finish').onclick=()=>{if(!finished&&criteria.length)finish();};
$('reset').onclick=reset;
$('save').onclick=()=>download('rapid-pitch-transcript.txt','Rapid Pitch\nIdea: '+idea+'\nMode: '+mode+'\n\n'+transcript());
$('save-score').onclick=()=>{
 const d=review();
 download('rapid-pitch-scorecard.txt',['RAPID PITCH READINESS SCORECARD','Idea: '+idea,'Mode: '+mode,d.verdict+' — '+d.score+' / '+maxScore,'This is a review of your answers; outside claims were not verified.','',...d.rows.map(r=>r.criterion.title+' ('+r.assessment.score+'/2): '+(r.assessment.reason||'')+(r.assessment.evidence?'\n  Your evidence: '+r.assessment.evidence:'')+(r.assessment.score<2&&r.assessment.followup?'\n  Still to answer: '+r.assessment.followup:'')).flatMap(v=>[v,'']),'NEXT TESTS',...d.steps.map((s,i)=>(i+1)+'. '+s),'','CLOSING DISCUSSION',...closing.map(note=>(getRole(note.role)?.title||'Chair')+': '+note.text),'','TRANSCRIPT',transcript()].join('\n'));
};
$('print-score').onclick=()=>window.print();
async function check(){
 let status;try{status=await jsonRequest('/api/status');}catch{status={available:false};}
 const models=Array.isArray(status.models)?status.models.filter(x=>typeof x==='string'):[];$('models').replaceChildren(...models.map(v=>{const o=document.createElement('option');o.value=v;return o;}));
 $('connection').textContent=status.available?'Ollama available':'Ollama not detected';
 if(status.available&&models.length&&!models.includes($('model').value))$('model').value=models[0];
 return status;
}
if('speechSynthesis' in window)window.speechSynthesis.getVoices();paint();connectionControls();check();showSessions();
