import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from "react";

// ═══════════════════════════════════════════════════════════════
// CONSTANTS & UTILITIES
// ═══════════════════════════════════════════════════════════════
const DAYS_S = ["DOM","LUN","MAR","MER","GIO","VEN","SAB"];
const DAYS_M = ["D","L","M","M","G","V","S"];
const DAYS_FULL = ["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
const MO = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];
const MO_S = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
const VIEWS = ["Giorno","Settimana","Mese","Anno","Agenda","4 Giorni"];
const HOURS = Array.from({length:24},(_,i)=>i);
const COLORS = [
  {n:"Pomodoro",h:"#d50000"},{n:"Fenicottero",h:"#e67c73"},{n:"Mandarino",h:"#f4511e"},
  {n:"Banana",h:"#f6bf26"},{n:"Salvia",h:"#33b679"},{n:"Basilico",h:"#0b8043"},
  {n:"Pavone",h:"#039be5"},{n:"Mirtillo",h:"#3f51b5"},{n:"Ghiacciaio",h:"#a79b8e"},
];
const RECUR = [{v:"none",l:"Non si ripete"},{v:"daily",l:"Ogni giorno"},{v:"weekly",l:"Ogni settimana"},{v:"biweekly",l:"Ogni 2 settimane"},{v:"monthly",l:"Ogni mese"},{v:"yearly",l:"Ogni anno"},{v:"weekdays",l:"Lun-Ven"}];
const REMINDERS = [{v:0,l:"Al momento"},{v:5,l:"5 min prima"},{v:10,l:"10 min prima"},{v:15,l:"15 min prima"},{v:30,l:"30 min prima"},{v:60,l:"1 ora prima"},{v:1440,l:"1 giorno prima"}];

const pad=n=>String(n).padStart(2,"0");
const fd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)};
const sd=(a,b)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();
const cd=d=>new Date(d.getTime());
const ad=(d,n)=>{const r=cd(d);r.setDate(r.getDate()+n);return r};
const ws=d=>{const r=cd(d);r.setDate(r.getDate()-r.getDay());r.setHours(0,0,0,0);return r};
const dm=(y,m)=>new Date(y,m+1,0).getDate();
const tm=t=>{const[h,m]=t.split(":").map(Number);return h*60+m};
const mt=m=>`${pad(Math.floor(m/60)%24)}:${pad(m%60)}`;
const fl=h=>h===0?"":h<12?`${h} AM`:h===12?"12 PM":`${h-12} PM`;

function mg(y,m){const f=new Date(y,m,1).getDay(),d=dm(y,m),p=dm(y,m-1),c=[];for(let i=0;i<f;i++)c.push({d:p-f+1+i,c:false,dt:new Date(y,m-1,p-f+1+i)});for(let i=1;i<=d;i++)c.push({d:i,c:true,dt:new Date(y,m,i)});while(c.length<42)c.push({d:c.length-f-d+1,c:false,dt:new Date(y,m+1,c.length-f-d+1)});const r=[];for(let i=0;i<c.length;i+=7)r.push(c.slice(i,i+7));return r}

function expandRec(ev,rs,re){if(!ev.rec||ev.rec==="none")return[ev];const R=[];const b=pd(ev.date);let c=cd(b);let n=0;while(c<=re&&n<200){if(c>=rs){if(ev.rec==="weekdays"&&(c.getDay()===0||c.getDay()===6)){c=ad(c,1);n++;continue}R.push({...ev,date:fd(c),id:`${ev.id}_${fd(c)}`,bid:ev.id})}n++;switch(ev.rec){case"daily":c=ad(c,1);break;case"weekly":c=ad(c,7);break;case"biweekly":c=ad(c,14);break;case"monthly":c=new Date(c.getFullYear(),c.getMonth()+1,b.getDate());break;case"yearly":c=new Date(c.getFullYear()+1,b.getMonth(),b.getDate());break;case"weekdays":c=ad(c,1);break;default:return R}}return R}

// ICS Export
function toICS(events){
  let s="BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//MyCalendar//IT\n";
  events.forEach(e=>{
    const ds=e.date.replace(/-/g,"");
    s+=`BEGIN:VEVENT\nDTSTART:${ds}T${e.st.replace(":","")+"00"}\nDTEND:${ds}T${e.et.replace(":","")+"00"}\nSUMMARY:${e.title}\n`;
    if(e.loc)s+=`LOCATION:${e.loc}\n`;if(e.desc)s+=`DESCRIPTION:${e.desc}\n`;
    s+="END:VEVENT\n";
  });
  return s+"END:VCALENDAR";
}

function parseICS(text){
  const events=[];const blocks=text.split("BEGIN:VEVENT");
  blocks.slice(1).forEach(b=>{
    const get=k=>{const m=b.match(new RegExp(`${k}[;:]([^\\n]+)`));return m?m[1].trim():""};
    const dtst=get("DTSTART").replace(/[TZ]/g,"");
    const dtet=get("DTEND").replace(/[TZ]/g,"");
    if(dtst.length>=8){
      events.push({id:Date.now().toString()+Math.random().toString(36).slice(2,6),title:get("SUMMARY")||"Evento importato",
        date:`${dtst.slice(0,4)}-${dtst.slice(4,6)}-${dtst.slice(6,8)}`,
        st:dtst.length>=12?`${dtst.slice(8,10)}:${dtst.slice(10,12)}`:"09:00",
        et:dtet.length>=12?`${dtet.slice(8,10)}:${dtet.slice(10,12)}`:"10:00",
        color:"#1a73e8",cid:"c1",desc:get("DESCRIPTION"),loc:get("LOCATION"),
        ad:false,rec:"none",rem:10,guests:""});
    }
  });
  return events;
}

// Storage
const SK="mc_ev",SC="mc_cal",SS="mc_set",ST="mc_trash";
function ld(k,fb){try{const r=localStorage.getItem(k);return r?JSON.parse(r):fb}catch{return fb}}
function sv(k,d){try{localStorage.setItem(k,JSON.stringify(d))}catch{}}

// ─── SVG ICONS ────────────────────────────────────────────────
const I=({p,s=20,c="#5f6368"})=><svg width={s} height={s} viewBox="0 0 24 24" fill={c}><path d={p}/></svg>;
const IC={
  menu:"M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
  lt:"M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  rt:"M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  sr:"M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  st:"M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  cl:"M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  ck:"M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  add:"M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  dn:"M7 10l5 5 5-5z",
  del:"M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  ed:"M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  tm:"M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
  loc:"M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z",
  ppl:"M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3z",
  nt:"M3 18h12v-2H3v2zM3 6v2h18V6H3zm0 7h18v-2H3v2z",
  rp:"M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z",
  bl:"M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
  pt:"M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-1-.01-.83.67-1.5 1.49-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z",
  undo:"M12.5 8c-2.65 0-5.05.98-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z",
  redo:"M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z",
  print:"M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z",
  exp:"M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  imp:"M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z",
  dark:"M9.37 5.51A7.35 7.35 0 006.88 7.9 7.23 7.23 0 005 12.88 7.14 7.14 0 0012.12 20a7.23 7.23 0 004.98-1.88 7.35 7.35 0 002.39-2.49A9.37 9.37 0 019.37 5.51z",
  rest:"M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
  copy:"M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
  back:"M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  keep:"M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z",
  task:"M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm-1 7V3.5L18.5 9H13zM7 17l2-2h.01L7 17zm0-4l2-2 2 2-2 2-2-2zm6 4l-2-2 2-2 2 2-2 2z",
  contact:"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
  map:"M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z",
  cal:"M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z",
};

// ═══════════════════════════════════════════════════════════════
// CONTEXT & STATE
// ═══════════════════════════════════════════════════════════════
const Ctx = createContext();

const DEF_CALS=[
  {id:"c1",name:"Edoardo",color:"#1a73e8",on:true,t:"mine"},
  {id:"c2",name:"Lavoro",color:"#0b8043",on:true,t:"mine"},
  {id:"c3",name:"Promemoria",color:"#8e24aa",on:true,t:"mine"},
  {id:"c4",name:"Attività",color:"#039be5",on:true,t:"mine"},
  {id:"c5",name:"Compleanni",color:"#f4511e",on:true,t:"mine"},
  {id:"c6",name:"Festività in Italia",color:"#0b8043",on:true,t:"other"},
  {id:"c7",name:"Fasi lunari",color:"#616161",on:false,t:"other"},
];

const DEF_SET={tz:"GMT+01",weekStart:0,defaultView:"Settimana",defaultDur:60,showWeekNums:false,showDeclined:false,defaultReminder:10,reducedMotion:false,density:"normal",dark:false};

function samples(){
  const t=new Date(),ds=fd(t),tm2=fd(ad(t,1)),da=fd(ad(t,2)),ye=fd(ad(t,-1));
  return[
    {id:"e1",title:"Stand-up meeting",date:ds,st:"09:00",et:"09:30",color:"#1a73e8",cid:"c1",desc:"Sync giornaliero col team",loc:"Google Meet",ad:false,rec:"weekdays",rem:10,guests:"marco@email.com"},
    {id:"e2",title:"Pranzo",date:ds,st:"12:30",et:"13:30",color:"#33b679",cid:"c1",desc:"",loc:"",ad:false,rec:"none",rem:15,guests:""},
    {id:"e3",title:"Sprint review",date:ds,st:"15:00",et:"16:30",color:"#8e24aa",cid:"c2",desc:"Review Q1",loc:"Sala riunioni",ad:false,rec:"biweekly",rem:30,guests:"team@email.com"},
    {id:"e4",title:"Palestra",date:ds,st:"18:00",et:"19:30",color:"#f4511e",cid:"c1",desc:"Push day",loc:"FitActive",ad:false,rec:"none",rem:60,guests:""},
    {id:"e5",title:"Deploy sito",date:tm2,st:"10:00",et:"11:30",color:"#1a73e8",cid:"c2",desc:"Deploy su Vercel",loc:"",ad:false,rec:"none",rem:30,guests:""},
    {id:"e6",title:"Call marketing",date:tm2,st:"14:00",et:"15:00",color:"#039be5",cid:"c2",desc:"",loc:"Zoom",ad:false,rec:"weekly",rem:10,guests:""},
    {id:"e7",title:"Dentista",date:da,st:"11:00",et:"12:00",color:"#e67c73",cid:"c1",desc:"Controllo",loc:"Studio Dr. Rossi",ad:false,rec:"none",rem:1440,guests:""},
    {id:"e8",title:"Deadline progetto",date:ds,st:"00:00",et:"23:59",color:"#d50000",cid:"c2",desc:"Consegna",loc:"",ad:true,rec:"none",rem:1440,guests:""},
    {id:"e9",title:"Compleanno Marco",date:da,st:"00:00",et:"23:59",color:"#f4511e",cid:"c5",desc:"",loc:"",ad:true,rec:"yearly",rem:1440,guests:""},
  ];
}

// ═══════════════════════════════════════════════════════════════
// TOAST NOTIFICATION
// ═══════════════════════════════════════════════════════════════
function Toast({msg,action,onAction,onClose}){
  useEffect(()=>{const t=setTimeout(onClose,4000);return()=>clearTimeout(t)},[onClose]);
  return(<div style={{position:"fixed",bottom:24,left:"50%",transform:"translateX(-50%)",background:"#323232",color:"#fff",padding:"12px 16px",borderRadius:8,display:"flex",alignItems:"center",gap:12,fontSize:14,boxShadow:"0 6px 20px rgba(0,0,0,.3)",zIndex:2000,animation:"slideUp .3s ease",maxWidth:400}}>
    <span>{msg}</span>
    {action&&<button onClick={onAction} style={{background:"none",border:"none",color:"#8ab4f8",cursor:"pointer",fontWeight:500,fontSize:14,fontFamily:"inherit",whiteSpace:"nowrap"}}>{action}</button>}
  </div>);
}

// ═══════════════════════════════════════════════════════════════
// CONTEXT MENU
// ═══════════════════════════════════════════════════════════════
function CtxMenu({pos,items,onClose}){
  return(<><div style={{position:"fixed",inset:0,zIndex:300}} onClick={onClose}/>
    <div style={{position:"fixed",left:Math.min(pos.x,innerWidth-200),top:Math.min(pos.y,innerHeight-200),background:"#fff",borderRadius:8,boxShadow:"0 8px 16px rgba(0,0,0,.15)",zIndex:301,padding:"4px 0",minWidth:180}}>
      {items.map((it,i)=>it.sep?<div key={i} style={{height:1,background:"#e0e0e0",margin:"4px 0"}}/>:
        <div key={i} onClick={()=>{it.fn();onClose()}} style={{padding:"8px 16px",cursor:"pointer",fontSize:13,color:it.danger?"#d50000":"#3c4043",display:"flex",alignItems:"center",gap:10}}
          onMouseEnter={e=>e.currentTarget.style.background="#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
          {it.icon&&<I p={it.icon} s={16} c={it.danger?"#d50000":"#5f6368"}/>}{it.label}
        </div>
      )}
    </div></>);
}

// ═══════════════════════════════════════════════════════════════
// MINI CALENDAR
// ═══════════════════════════════════════════════════════════════
function MiniCal({cur,onSel,wk}){
  const[vm,svm]=useState(cur.getMonth());const[vy,svy]=useState(cur.getFullYear());const today=new Date();
  const grid=mg(vy,vm);
  useEffect(()=>{svm(cur.getMonth());svy(cur.getFullYear())},[cur]);
  return(<div style={{padding:"0 12px",userSelect:"none"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 4px"}}>
      <span style={{fontSize:14,fontWeight:500}}>{MO[vm]} {vy}</span>
      <div style={{display:"flex",gap:2}}>
        <button onClick={()=>{if(vm===0){svm(11);svy(vy-1)}else svm(vm-1)}} style={BS}>‹</button>
        <button onClick={()=>{if(vm===11){svm(0);svy(vy+1)}else svm(vm+1)}} style={BS}>›</button>
      </div>
    </div>
    <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
      <thead><tr>{DAYS_M.map((d,i)=><th key={i} style={{padding:"4px 0",color:"#70757a",fontWeight:500,textAlign:"center"}}><abbr title={DAYS_FULL[i]} style={{textDecoration:"none"}}>{d}</abbr></th>)}</tr></thead>
      <tbody>{grid.map((r,ri)=>{const rws=ws(r[0].dt);const sel=wk&&sd(rws,wk);
        return(<tr key={ri} style={{background:sel?"#e8f0fe":"transparent"}}>{r.map((c,ci)=>{const ist=sd(c.dt,today);
          return(<td key={ci} onClick={()=>onSel(c.dt)} style={{textAlign:"center",padding:"1px 0",cursor:"pointer"}}>
            <div style={{width:24,height:24,lineHeight:"24px",borderRadius:"50%",margin:"0 auto",background:ist?"#1a73e8":"transparent",color:!c.c?"#bbb":ist?"#fff":"#3c4043",fontWeight:ist?500:400,transition:"background .1s"}}
              onMouseEnter={e=>{if(!ist)e.currentTarget.style.background="#f1f3f4"}} onMouseLeave={e=>{if(!ist)e.currentTarget.style.background="transparent"}}>{c.d}</div>
          </td>)})}</tr>)})}</tbody>
    </table>
  </div>);
}

// ═══════════════════════════════════════════════════════════════
// SIDEBAR CALENDAR SECTION
// ═══════════════════════════════════════════════════════════════
function CalSec({title,cals,onTog,onCol}){
  const[ex,sex]=useState(true);const[cm,scm]=useState(null);
  return(<div style={{padding:"4px 0"}}>
    <div onClick={()=>sex(!ex)} style={{display:"flex",alignItems:"center",cursor:"pointer",padding:"6px 16px",fontSize:13,fontWeight:500,color:"#3c4043",gap:8}}>
      <span style={{fontSize:9,transform:ex?"rotate(90deg)":"rotate(0)",transition:"transform .15s",color:"#5f6368"}}>▶</span>{title}
    </div>
    {ex&&cals.map(c=>(
      <div key={c.id} style={{display:"flex",alignItems:"center",padding:"3px 16px 3px 28px",fontSize:13,gap:8,cursor:"pointer"}}
        onMouseEnter={e=>e.currentTarget.style.background="#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}
        onContextMenu={e=>{e.preventDefault();scm({id:c.id,x:e.clientX,y:e.clientY})}}>
        <div onClick={()=>onTog(c.id)} title={c.on?"Nascondi":"Mostra"} style={{width:18,height:18,borderRadius:3,border:`2px solid ${c.color}`,background:c.on?c.color:"transparent",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,transition:"background .15s, opacity .15s",opacity:c.on?1:.5}}>
          {c.on&&<I p={IC.ck} s={14} c="#fff"/>}</div>
        <span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",opacity:c.on?1:.55,transition:"opacity .15s"}}>{c.name}</span>
      </div>
    ))}
    {cm&&<CtxMenu pos={{x:cm.x,y:cm.y}} onClose={()=>scm(null)} items={COLORS.map(col=>({label:col.n,fn:()=>onCol(cm.id,col.h),icon:IC.pt}))}/>}
  </div>);
}

// ═══════════════════════════════════════════════════════════════
// EVENT MODAL
// ═══════════════════════════════════════════════════════════════
function EvModal({open,onClose,onSave,onDel,data,cals}){
  const[f,sf]=useState({title:"",date:"",st:"09:00",et:"10:00",color:"#1a73e8",cid:"c1",desc:"",loc:"",ad:false,rec:"none",rem:10,guests:""});
  const[tab,stab]=useState("ev");
  useEffect(()=>{if(data)sf({title:data.title||"",date:data.date||fd(new Date()),st:data.st||"09:00",et:data.et||"10:00",color:data.color||"#1a73e8",cid:data.cid||"c1",desc:data.desc||"",loc:data.loc||"",ad:!!data.ad,rec:data.rec||"none",rem:data.rem??10,guests:data.guests||""})},[data]);
  if(!open)return null;
  const isE=!!data?.id;const s=(k,v)=>sf(p=>({...p,[k]:v}));
  const save=()=>{if(!f.title.trim())return;onSave({...f,id:data?.id||Date.now().toString()+Math.random().toString(36).slice(2,5),ad:f.ad});onClose()};
  const mc=cals.filter(c=>c.t==="mine");
  return(
    <div style={{position:"fixed",inset:0,zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.32)"}}/>
      <div style={{position:"relative",background:"#fff",borderRadius:12,width:460,maxWidth:"95vw",maxHeight:"88vh",overflow:"auto",boxShadow:"0 24px 38px 3px rgba(0,0,0,.14)"}}>
        <div style={{background:"#f8f9fa",padding:"10px 16px",display:"flex",justifyContent:"space-between",alignItems:"center",borderBottom:"1px solid #e0e0e0",position:"sticky",top:0,zIndex:1}}>
          <div style={{display:"flex",gap:4}}>{["ev","task"].map(t=><button key={t} onClick={()=>stab(t)} style={{padding:"5px 14px",borderRadius:16,border:"none",fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:"inherit",background:tab===t?"#e8f0fe":"transparent",color:tab===t?"#1a73e8":"#5f6368"}}>{t==="ev"?"Evento":"Attività"}</button>)}</div>
          <button onClick={onClose} style={BS} title="Chiudi"><I p={IC.cl} s={18}/></button>
        </div>
        <div style={{padding:"14px 20px"}}>
          <input autoFocus placeholder={tab==="ev"?"Aggiungi titolo":"Aggiungi attività"} value={f.title} onChange={e=>s("title",e.target.value)} onKeyDown={e=>{if(e.key==="Enter")save()}}
            style={{width:"100%",boxSizing:"border-box",fontSize:22,fontWeight:400,border:"none",borderBottom:"2px solid #1a73e8",outline:"none",padding:"6px 0",marginBottom:14,color:"#3c4043",fontFamily:"inherit",background:"transparent"}}/>
          <R><I p={IC.tm} s={18} c="#5f6368"/><input type="date" value={f.date} onChange={e=>s("date",e.target.value)} style={INP}/>
            {!f.ad&&<><input type="time" value={f.st} onChange={e=>s("st",e.target.value)} style={{...INP,width:105}}/><span style={{color:"#5f6368"}}>–</span><input type="time" value={f.et} onChange={e=>s("et",e.target.value)} style={{...INP,width:105}}/></>}</R>
          <label style={{display:"flex",alignItems:"center",gap:8,margin:"0 0 12px 28px",fontSize:13,cursor:"pointer"}}><input type="checkbox" checked={f.ad} onChange={e=>s("ad",e.target.checked)} style={{accentColor:"#1a73e8"}}/>Tutto il giorno</label>
          <R><I p={IC.rp} s={18} c="#5f6368"/><select value={f.rec} onChange={e=>s("rec",e.target.value)} style={{...INP,flex:1}}>{RECUR.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select></R>
          <R><I p={IC.loc} s={18} c="#5f6368"/><input placeholder="Aggiungi luogo" value={f.loc} onChange={e=>s("loc",e.target.value)} style={{...INP,flex:1}}/></R>
          <R><I p={IC.ppl} s={18} c="#5f6368"/><input placeholder="Aggiungi invitati" value={f.guests} onChange={e=>s("guests",e.target.value)} style={{...INP,flex:1}}/></R>
          <R><I p={IC.bl} s={18} c="#5f6368"/><select value={f.rem} onChange={e=>s("rem",+e.target.value)} style={{...INP,flex:1}}>{REMINDERS.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select></R>
          <R style={{alignItems:"flex-start"}}><I p={IC.nt} s={18} c="#5f6368"/><textarea placeholder="Descrizione" value={f.desc} onChange={e=>s("desc",e.target.value)} rows={2} style={{...INP,flex:1,resize:"vertical",fontFamily:"inherit"}}/></R>
          <R><I p={IC.pt} s={18} c="#5f6368"/><select value={f.cid} onChange={e=>s("cid",e.target.value)} style={INP}>{mc.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <div style={{display:"flex",gap:4}}>{COLORS.slice(0,8).map(c=><div key={c.h} onClick={()=>s("color",c.h)} style={{width:20,height:20,borderRadius:"50%",background:c.h,cursor:"pointer",border:f.color===c.h?"2px solid #3c4043":"2px solid transparent",boxSizing:"border-box"}}/>)}</div></R>
        </div>
        <div style={{padding:"10px 20px",display:"flex",justifyContent:"space-between",background:"#f8f9fa",borderTop:"1px solid #e0e0e0",position:"sticky",bottom:0}}>
          <div>{isE&&<button onClick={()=>{onDel(data.id);onClose()}} style={{...BT,color:"#d50000"}} onMouseEnter={e=>e.currentTarget.style.background="#fce8e6"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>Elimina</button>}</div>
          <div style={{display:"flex",gap:8}}><button onClick={onClose} style={{...BT,color:"#5f6368"}} onMouseEnter={e=>e.currentTarget.style.background="#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>Annulla</button>
            <button onClick={save} style={{...BT,background:"#1a73e8",color:"#fff"}} onMouseEnter={e=>e.currentTarget.style.background="#1765cc"} onMouseLeave={e=>e.currentTarget.style.background="#1a73e8"}>Salva</button></div>
        </div>
      </div>
    </div>
  );
}
const R=({children,style={}})=><div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,...style}}>{children}</div>;
const INP={padding:"7px 10px",border:"1px solid #dadce0",borderRadius:4,fontSize:14,color:"#3c4043",outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
const BT={padding:"7px 20px",borderRadius:20,border:"none",cursor:"pointer",fontSize:14,fontWeight:500,fontFamily:"inherit",background:"transparent",transition:"background .15s"};
const BS={width:32,height:32,borderRadius:"50%",border:"none",background:"transparent",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,color:"#5f6368",flexShrink:0};

// ═══════════════════════════════════════════════════════════════
// EVENT POPUP
// ═══════════════════════════════════════════════════════════════
function EvPop({ev,pos,onClose,onEdit,onDel,onDup}){
  if(!ev)return null;const d=pd(ev.date);
  return(<><div style={{position:"fixed",inset:0,zIndex:900}} onClick={onClose}/>
    <div onClick={e=>e.stopPropagation()} style={{position:"fixed",left:Math.min(pos.x,innerWidth-340),top:Math.min(pos.y,innerHeight-260),background:"#fff",borderRadius:12,width:310,boxShadow:"0 12px 28px rgba(0,0,0,.2)",zIndex:901,overflow:"hidden"}}>
      <div style={{height:8,background:ev.color}}/>
      <div style={{padding:"10px 14px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
          <div style={{flex:1}}>
            <div style={{fontSize:16,fontWeight:400,marginBottom:4}}>{ev.title}</div>
            <div style={{fontSize:12,color:"#70757a"}}>{d.toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long"})}</div>
            <div style={{fontSize:12,color:"#70757a"}}>{ev.ad?"Tutto il giorno":`${ev.st} – ${ev.et}`}</div>
          </div>
          <div style={{display:"flex",gap:2}}>
            <button onClick={()=>onEdit(ev)} style={BS} title="Modifica"><I p={IC.ed} s={16}/></button>
            <button onClick={()=>onDup(ev)} style={BS} title="Duplica"><I p={IC.copy} s={16}/></button>
            <button onClick={()=>onDel(ev.bid||ev.id)} style={BS} title="Elimina"><I p={IC.del} s={16}/></button>
            <button onClick={onClose} style={BS} title="Chiudi"><I p={IC.cl} s={16}/></button>
          </div>
        </div>
        {ev.loc&&<div style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:"#3c4043",marginTop:6}}><I p={IC.loc} s={14} c="#5f6368"/>{ev.loc}</div>}
        {ev.guests&&<div style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:"#3c4043",marginTop:4}}><I p={IC.ppl} s={14} c="#5f6368"/>{ev.guests}</div>}
        {ev.rec&&ev.rec!=="none"&&<div style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:"#3c4043",marginTop:4}}><I p={IC.rp} s={14} c="#5f6368"/>{RECUR.find(r=>r.v===ev.rec)?.l}</div>}
        {ev.desc&&<div style={{fontSize:12,color:"#3c4043",marginTop:6,paddingTop:6,borderTop:"1px solid #e0e0e0"}}>{ev.desc}</div>}
      </div>
    </div></>);
}

// ═══════════════════════════════════════════════════════════════
// TIME GRID (shared by Day/Week/4Day)
// ═══════════════════════════════════════════════════════════════
function TGrid({days,events,cals,onCell,onEvt,onCtx,onMove,onResize}){
  const ref=useRef();const ghostRef=useRef(null);const dragRef=useRef(null);const scrollIv=useRef(null);
  const[now,sn]=useState(new Date());const today=new Date();
  const[dnd,sdnd]=useState(null);const[hov,shov]=useState(null);
  const enIds=new Set(cals.filter(c=>c.on).map(c=>c.id));
  useEffect(()=>{const iv=setInterval(()=>sn(new Date()),30000);return()=>clearInterval(iv)},[]);
  useEffect(()=>{if(ref.current){ref.current.scrollTop=Math.max(0,(new Date().getHours()-2)*60)}},[days[0]?.getTime()]);
  const gev=d=>{const ds=fd(d);return events.filter(e=>e.date===ds&&!e.ad&&enIds.has(e.cid))};
  const layout=evts=>{if(!evts.length)return[];const s=[...evts].sort((a,b)=>tm(a.st)-tm(b.st));const cols=[];const r=[];
    for(const e of s){const st=tm(e.st);let placed=false;for(let c=0;c<cols.length;c++){if(cols[c]<=st){cols[c]=tm(e.et);r.push({...e,col:c});placed=true;break}}if(!placed){cols.push(tm(e.et));r.push({...e,col:cols.length-1})}}
    const mx=cols.length;return r.map(e=>({...e,tc:mx}))};

  const nowT=now.getHours()*60+now.getMinutes();const isCW=days.some(d=>sd(d,today));
  const nD=days.length;

  // Grid position from mouse coords
  const gp=(cx,cy)=>{if(!ref.current)return null;const r=ref.current.getBoundingClientRect();const cw=(r.width-65-12)/nD;
    return{di:Math.max(0,Math.min(nD-1,Math.floor((cx-r.left-65)/cw))),min:Math.max(0,Math.min(1425,Math.round((cy-r.top+ref.current.scrollTop)/15)*15)),colW:cw,gr:r}};
  // Auto-scroll near edges
  const startScr=cy=>{stopScr();if(!ref.current)return;const r=ref.current.getBoundingClientRect();const td=cy-r.top,bd=r.bottom-cy;
    let sp=0;if(td<40)sp=-(40-td)*.5;else if(bd<40)sp=(40-bd)*.5;if(sp)scrollIv.current=setInterval(()=>{if(ref.current)ref.current.scrollTop+=sp},16)};
  const stopScr=()=>{if(scrollIv.current){clearInterval(scrollIv.current);scrollIv.current=null}};
  // Ghost helpers (direct DOM for perf)
  const showG=(l,t,w,h,col,title,label)=>{const g=ghostRef.current;if(!g)return;Object.assign(g.style,{display:'block',left:l+'px',top:t+'px',width:w+'px',height:Math.max(h,18)+'px',background:col});
    g.innerHTML=`<div style="font-size:12px;font-weight:500;color:#fff;padding:2px 6px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title}</div><div style="font-size:11px;color:rgba(255,255,255,.9);padding:0 6px">${label}</div>`};
  const hideG=()=>{if(ghostRef.current)ghostRef.current.style.display='none'};
  useEffect(()=>()=>{stopScr();document.body.style.cursor='';document.body.style.userSelect=''},[]);

  // ── CREATE DRAG (click+drag on empty cell) ──
  const onCellMD=(e,di)=>{if(e.button!==0||dragRef.current)return;const rc=ref.current.getBoundingClientRect();const y=e.clientY-rc.top+ref.current.scrollTop;
    const sm=Math.floor(y/15)*15;const ds=fd(days[di]);dragRef.current={type:'create',sm,em:sm+15,ds,di};sdnd({type:'create',di,sm,em:sm+15,ds});
    const mm=e2=>{if(!ref.current)return;const y2=e2.clientY-ref.current.getBoundingClientRect().top+ref.current.scrollTop;
      const em=Math.min(1440,Math.max(sm+15,Math.ceil(y2/15)*15));dragRef.current.em=em;sdnd(p=>p?.type==='create'?{...p,em}:p);startScr(e2.clientY)};
    const mu=()=>{window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);stopScr();
      const c=dragRef.current;if(c?.type==='create'){const s2=Math.min(c.sm,c.em),e2=Math.max(c.sm,c.em);if(e2-s2>=15)onCell(c.ds,Math.floor(s2/60),s2%60,Math.floor(e2/60),e2%60)}
      dragRef.current=null;sdnd(null)};
    window.addEventListener('mousemove',mm);window.addEventListener('mouseup',mu)};

  // ── MOVE DRAG (mousedown on event body) ──
  const onEvMD=(e,ev,di)=>{if(e.button!==0||dragRef.current||ev.ad)return;e.stopPropagation();
    const sx=e.clientX,sy=e.clientY,dur=tm(ev.et)-tm(ev.st),stMin=tm(ev.st);
    const rc=ref.current.getBoundingClientRect();const offMin=Math.round(Math.max(0,sy-rc.top+ref.current.scrollTop-stMin)/15)*15;
    let started=false;let timer=setTimeout(()=>{if(!started)go()},150);
    const go=()=>{started=true;document.body.style.cursor='grabbing';document.body.style.userSelect='none';
      dragRef.current={type:'move',ev,dur,offMin,newDate:ev.date,newStart:stMin};sdnd({type:'move',evId:ev.bid||ev.id})};
    const mm=e2=>{if(!started){if(Math.abs(e2.clientX-sx)>4||Math.abs(e2.clientY-sy)>4){clearTimeout(timer);go()}else return}
      const p=gp(e2.clientX,e2.clientY);if(!p)return;const ns=Math.max(0,Math.min(1440-dur,Math.round((p.min-dragRef.current.offMin)/15)*15));
      dragRef.current.newDate=fd(days[p.di]);dragRef.current.newStart=ns;
      showG(p.gr.left+65+p.di*p.colW+2,p.gr.top+ns-ref.current.scrollTop,p.colW-4,dur-2,ev.color,ev.title,`${mt(ns)} – ${mt(ns+dur)}`);startScr(e2.clientY)};
    const mu=()=>{clearTimeout(timer);window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      stopScr();document.body.style.cursor='';document.body.style.userSelect='';hideG();
      if(started&&dragRef.current?.newDate!=null){const d=dragRef.current;if(d.newDate!==ev.date||d.newStart!==stMin)onMove(ev.bid||ev.id,d.newDate,mt(d.newStart),mt(d.newStart+dur))}
      else if(!started)onEvt(ev,{clientX:sx,clientY:sy,stopPropagation(){},preventDefault(){}});
      dragRef.current=null;sdnd(null)};
    const kd=e2=>{if(e2.key==='Escape'){clearTimeout(timer);window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      stopScr();document.body.style.cursor='';document.body.style.userSelect='';hideG();dragRef.current=null;sdnd(null)}};
    window.addEventListener('mousemove',mm);window.addEventListener('mouseup',mu);window.addEventListener('keydown',kd)};

  // ── RESIZE DRAG (mousedown on bottom handle) ──
  const onRzMD=(e,ev)=>{if(e.button!==0||dragRef.current)return;e.stopPropagation();e.preventDefault();
    const stMin=tm(ev.st),origEnd=tm(ev.et);document.body.style.cursor='s-resize';document.body.style.userSelect='none';
    dragRef.current={type:'resize',ev,curEnd:origEnd};sdnd({type:'resize',evId:ev.bid||ev.id,newEnd:origEnd});
    const mm=e2=>{if(!ref.current)return;const rc=ref.current.getBoundingClientRect();const raw=e2.clientY-rc.top+ref.current.scrollTop;
      const snp=Math.max(stMin+15,Math.min(1440,Math.round(raw/15)*15));if(snp!==dragRef.current.curEnd){dragRef.current.curEnd=snp;sdnd(p=>p?{...p,newEnd:snp}:p)}startScr(e2.clientY)};
    const mu=()=>{window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      stopScr();document.body.style.cursor='';document.body.style.userSelect='';
      const fe=dragRef.current?.curEnd;if(fe!=null&&fe!==origEnd)onResize(ev.bid||ev.id,mt(fe));dragRef.current=null;sdnd(null)};
    const kd=e2=>{if(e2.key==='Escape'){window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      stopScr();document.body.style.cursor='';document.body.style.userSelect='';dragRef.current=null;sdnd(null)}};
    window.addEventListener('mousemove',mm);window.addEventListener('mouseup',mu);window.addEventListener('keydown',kd)};

  // All day events row
  const adByDay=days.map(d=>{const ds=fd(d);return events.filter(e=>e.date===ds&&e.ad&&enIds.has(e.cid))});
  const hasAd=adByDay.some(a=>a.length>0);

  return(<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
    {/* All day */}
    {hasAd&&<div style={{display:"flex",borderBottom:"1px solid #e0e0e0",minHeight:28}}>
      <div style={{width:65,flexShrink:0,fontSize:10,color:"#70757a",paddingTop:4,textAlign:"right",paddingRight:8}}/>
      {days.map((d,i)=><div key={i} style={{flex:1,borderLeft:"1px solid #ebebeb",padding:"2px 2px"}}>
        {adByDay[i].slice(0,3).map(ev=><div key={ev.id} title={`${ev.title}${ev.loc?` - ${ev.loc}`:''}`} onClick={e=>{e.stopPropagation();if(!dnd)onEvt(ev,e)}} onContextMenu={e=>{e.preventDefault();if(!dnd)onCtx(ev,e)}}
          style={{fontSize:11,padding:"2px 6px",marginBottom:1,borderRadius:4,background:ev.color,color:"#fff",cursor:"pointer",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:500}}>{ev.title}</div>)}
      </div>)}
      <div style={{width:12}}/>
    </div>}
    {/* Grid */}
    <div ref={ref} style={{flex:1,overflow:"auto",position:"relative",cursor:dnd?.type==='create'?"crosshair":"default"}}>
      <div style={{position:"relative",minHeight:24*60}}>
        {HOURS.map(h=><div key={h} style={{display:"flex",height:60}}>
          <div style={{width:65,flexShrink:0,textAlign:"right",paddingRight:8,fontSize:11,color:"#70757a",position:"relative",top:-7,userSelect:"none"}}>{fl(h)}</div>
          {days.map((d,di)=><div key={di} onMouseDown={e=>onCellMD(e,di)} style={{flex:1,borderLeft:"1px solid #ebebeb",borderTop:"1px solid #ebebeb",cursor:"crosshair",position:"relative"}}>
            <div style={{position:"absolute",top:30,left:0,right:0,height:1,background:"#f5f5f5"}}/></div>)}
          <div style={{width:12}}/>
        </div>)}

        {days.map((d,di)=>{const laid=layout(gev(d));return laid.map(ev=>{
          const isMov=dnd?.type==='move'&&(dnd.evId===ev.id||dnd.evId===ev.bid);
          const isRz=dnd?.type==='resize'&&(dnd.evId===ev.id||dnd.evId===ev.bid);
          const evSt=tm(ev.st),evEt=isRz?dnd.newEnd:tm(ev.et);
          const top=evSt,h=Math.max(evEt-evSt,18),cw=100/ev.tc,lp=ev.col*cw;
          return(<div key={ev.id} title={`${ev.title}\n${isRz?`${ev.st} – ${mt(dnd.newEnd)}`:`${ev.st} – ${ev.et}`}${ev.loc?`\n${ev.loc}`:''}`}
            onMouseDown={e=>onEvMD(e,ev,di)} onContextMenu={e=>{e.preventDefault();if(!dnd)onCtx(ev,e)}}
            onMouseEnter={()=>{if(!dnd)shov(ev.id)}} onMouseLeave={()=>shov(null)}
            style={{position:"absolute",top,height:h-2,left:`calc(65px + (${di} + ${lp/100}) * ((100% - 77px) / ${nD}) + 2px)`,
              width:`calc(((100% - 77px) / ${nD}) * ${cw/100} - 4px)`,background:ev.color,borderRadius:6,padding:"2px 6px",
              cursor:isRz?'s-resize':dnd?'default':'grab',color:"#fff",fontSize:12,fontWeight:500,overflow:"visible",
              boxShadow:isRz?"0 4px 12px rgba(0,0,0,.3)":"0 1px 2px rgba(0,0,0,.1)",borderLeft:`3px solid ${ev.color}`,
              zIndex:isRz?20:5,opacity:isMov?.35:1,outline:isMov?`2px dashed ${ev.color}`:'none',
              transition:dnd?'none':'box-shadow .15s'}}>
            <div style={{lineHeight:"16px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",pointerEvents:"none"}}>{ev.title}</div>
            {h>32&&<div style={{fontSize:11,fontWeight:400,opacity:.9,pointerEvents:"none"}}>{isRz?`${ev.st} – ${mt(dnd.newEnd)}`:`${ev.st} – ${ev.et}`}</div>}
            {h>52&&ev.loc&&<div style={{fontSize:10,opacity:.8,marginTop:1,pointerEvents:"none"}}>{ev.loc}</div>}
            <div onMouseDown={e=>onRzMD(e,ev)} style={{position:"absolute",bottom:0,left:0,right:0,height:8,cursor:"s-resize",
              display:"flex",alignItems:"center",justifyContent:"center",borderRadius:"0 0 6px 6px"}}>
              {(hov===ev.id||isRz)&&<div style={{width:16,height:3,background:"rgba(255,255,255,.6)",borderRadius:2}}/>}
            </div>
          </div>)})})}

        {dnd?.type==='create'&&<div style={{position:"absolute",top:dnd.sm,height:Math.max(dnd.em-dnd.sm,15)-2,
          left:`calc(65px + ${dnd.di} * ((100% - 77px) / ${nD}) + 2px)`,width:`calc((100% - 77px) / ${nD} - 4px)`,
          background:"rgba(26,115,232,.3)",border:"2px solid #1a73e8",borderRadius:6,zIndex:15,pointerEvents:"none"}}>
          <div style={{fontSize:11,color:"#1a73e8",fontWeight:500,padding:"2px 6px"}}>{mt(dnd.sm)} – {mt(dnd.em)}</div></div>}

        {isCW&&(()=>{const ti=days.findIndex(d=>sd(d,today));if(ti===-1)return null;
          return(<div style={{position:"absolute",top:nowT,left:65,right:12,height:0,zIndex:10,pointerEvents:"none"}}>
            <div style={{position:"absolute",left:`calc(${ti} * (100% / ${nD}))`,width:`calc(100% / ${nD})`,height:2,background:"#ea4335"}}>
              <div style={{position:"absolute",left:-5,top:-4,width:10,height:10,borderRadius:"50%",background:"#ea4335"}}/></div></div>)})()}
      </div>
    </div>
    <div ref={ghostRef} style={{display:'none',position:'fixed',borderRadius:8,zIndex:100,pointerEvents:'none',
      boxShadow:'0 8px 24px rgba(0,0,0,.3)',opacity:.85,willChange:'transform',overflow:'hidden'}}/>
  </div>);
}

// Day headers for time grid views
function DayHdr({days,onDay}){const today=new Date();
  return(<div style={{display:"flex",borderBottom:"1px solid #e0e0e0",flexShrink:0}}>
    <div style={{width:65,flexShrink:0,fontSize:9,color:"#b0b0b0",textAlign:"right",paddingRight:8,paddingTop:30,letterSpacing:.2}} title="Fuso orario">GMT+01</div>
    {days.map((d,i)=>{const ist=sd(d,today);
      return(<div key={i} style={{flex:1,textAlign:"center",padding:"4px 0 2px",borderLeft:"1px solid #e0e0e0"}}>
        <div style={{fontSize:11,fontWeight:500,color:ist?"#1a73e8":"#70757a",textTransform:"uppercase",letterSpacing:.3}}>{DAYS_S[d.getDay()]}</div>
        <div onClick={()=>onDay&&onDay(d)} style={{fontSize:26,fontWeight:400,width:44,height:44,lineHeight:"44px",borderRadius:"50%",margin:"2px auto",
          color:ist?"#fff":"#3c4043",background:ist?"#1a73e8":"transparent",cursor:"pointer",transition:"background .15s"}}
          onMouseEnter={e=>{if(!ist)e.currentTarget.style.background="#f1f3f4"}} onMouseLeave={e=>{if(!ist)e.currentTarget.style.background=ist?"#1a73e8":"transparent"}}>{d.getDate()}</div>
      </div>)})}<div style={{width:12}}/></div>);
}

// View wrappers
function WeekV(p){const days=Array.from({length:7},(_,i)=>ad(p.wk,i));return(<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"auto"}}><div style={{minWidth:660,display:"flex",flexDirection:"column",flex:1}}><DayHdr days={days} onDay={p.onDay}/><TGrid {...p} days={days}/></div></div>)}
function DayV(p){return(<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}><DayHdr days={[p.date]} onDay={p.onDay}/><TGrid {...p} days={[p.date]}/></div>)}
function FourV(p){const days=Array.from({length:4},(_,i)=>ad(p.date,i));return(<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}><DayHdr days={days} onDay={p.onDay}/><TGrid {...p} days={days}/></div>)}

// Month View
function MonthV({cur,events,cals,onCell,onEvt,onCtx,onDay,onMove}){
  const y=cur.getFullYear(),m=cur.getMonth(),grid=mg(y,m),today=new Date();const enIds=new Set(cals.filter(c=>c.on).map(c=>c.id));
  const mref=useRef();const ghostRef2=useRef(null);const[mDnd,smDnd]=useState(null);
  // Month drag-to-move
  const onMEvMD=(e,ev)=>{if(e.button!==0)return;e.stopPropagation();
    const sx=e.clientX,sy=e.clientY;let started=false;let timer=setTimeout(()=>{if(!started)go()},150);
    const go=()=>{started=true;document.body.style.cursor='grabbing';document.body.style.userSelect='none';smDnd({evId:ev.bid||ev.id})};
    const mm=e2=>{if(!started){if(Math.abs(e2.clientX-sx)>4||Math.abs(e2.clientY-sy)>4){clearTimeout(timer);go()}else return}
      const g=ghostRef2.current;if(g){Object.assign(g.style,{display:'block',left:(e2.clientX+8)+'px',top:(e2.clientY+8)+'px'});
        g.textContent=ev.title}};
    const mu=e2=>{clearTimeout(timer);window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      document.body.style.cursor='';document.body.style.userSelect='';if(ghostRef2.current)ghostRef2.current.style.display='none';
      if(started){const el=document.elementFromPoint(e2.clientX,e2.clientY);const dc=el?.closest?.('[data-date]');
        if(dc&&dc.dataset.date!==ev.date)onMove(ev.bid||ev.id,dc.dataset.date,ev.st,ev.et)}
      else onEvt(ev,{clientX:sx,clientY:sy,stopPropagation(){},preventDefault(){}});
      smDnd(null)};
    const kd=e2=>{if(e2.key==='Escape'){clearTimeout(timer);window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',mu);window.removeEventListener('keydown',kd);
      document.body.style.cursor='';document.body.style.userSelect='';if(ghostRef2.current)ghostRef2.current.style.display='none';smDnd(null)}};
    window.addEventListener('mousemove',mm);window.addEventListener('mouseup',mu);window.addEventListener('keydown',kd)};

  return(<div ref={mref} style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",position:"relative"}}>
    <div style={{display:"flex",borderBottom:"1px solid #e0e0e0"}}>{DAYS_S.map((d,i)=><div key={i} style={{flex:1,textAlign:"center",padding:"8px 0",fontSize:11,fontWeight:500,color:"#70757a",textTransform:"uppercase"}}>{d}</div>)}</div>
    <div style={{flex:1,display:"flex",flexDirection:"column"}}>{grid.map((r,ri)=><div key={ri} style={{flex:1,display:"flex",minHeight:80,borderBottom:"1px solid #ebebeb"}}>
      {r.map((c,ci)=>{const ist=sd(c.dt,today);const ds=fd(c.dt);const evts=events.filter(e=>e.date===ds&&enIds.has(e.cid));
        return(<div key={ci} data-date={ds} onClick={()=>onCell(ds,9)} style={{flex:1,borderRight:ci<6?"1px solid #ebebeb":"none",padding:2,cursor:"pointer",overflow:"hidden",transition:"background .1s"}}
          onMouseEnter={e=>e.currentTarget.style.background="#f8f9fa"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
          <div onClick={e=>{e.stopPropagation();onDay(c.dt)}} style={{width:26,height:26,lineHeight:"26px",textAlign:"center",fontSize:12,borderRadius:"50%",margin:"0 auto 2px",cursor:"pointer",
            color:ist?"#fff":!c.c?"#bbb":"#3c4043",background:ist?"#1a73e8":"transparent"}}
            onMouseEnter={e=>{if(!ist)e.currentTarget.style.background="#e8eaed"}} onMouseLeave={e=>{if(!ist)e.currentTarget.style.background=ist?"#1a73e8":"transparent"}}>{c.d}</div>
          {evts.slice(0,3).map(ev=>{const isDragging=mDnd?.evId===ev.id||mDnd?.evId===ev.bid;
            return(<div key={ev.id} onMouseDown={e=>onMEvMD(e,ev)} onContextMenu={e=>{e.preventDefault();if(!mDnd)onCtx(ev,e)}}
            style={{fontSize:11,padding:"1px 4px",marginBottom:1,borderRadius:4,cursor:"grab",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",
              opacity:isDragging?.35:1,outline:isDragging?'2px dashed #999':'none',
              ...(ev.ad?{background:ev.color,color:"#fff",fontWeight:500}:{color:"#3c4043"})}}>
            {!ev.ad&&<span style={{display:"inline-block",width:7,height:7,borderRadius:"50%",background:ev.color,marginRight:3,verticalAlign:"middle"}}/>}
            {!ev.ad&&<span style={{fontSize:10,color:"#70757a",marginRight:2}}>{ev.st}</span>}{ev.title}</div>)})}
          {evts.length>3&&<div style={{fontSize:10,color:"#70757a",paddingLeft:4,cursor:"pointer"}} onClick={e=>{e.stopPropagation();onDay(c.dt)}}>+{evts.length-3}</div>}
        </div>)})}
    </div>)}</div>
    <div ref={ghostRef2} style={{display:'none',position:'fixed',background:'#1a73e8',color:'#fff',padding:'4px 10px',borderRadius:6,fontSize:12,fontWeight:500,
      zIndex:100,pointerEvents:'none',boxShadow:'0 6px 16px rgba(0,0,0,.3)',whiteSpace:'nowrap'}}/>
  </div>);
}

// Year View
function YearV({cur,events,cals,onM}){const y=cur.getFullYear(),today=new Date();const enIds=new Set(cals.filter(c=>c.on).map(c=>c.id));
  return(<div style={{flex:1,overflow:"auto",padding:20}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16,maxWidth:1000,margin:"0 auto"}}>
      {Array.from({length:12},(_,mi)=>{const grid=mg(y,mi);
        return(<div key={mi} onClick={()=>onM(mi)} style={{cursor:"pointer",padding:8,borderRadius:8,transition:"background .15s"}}
          onMouseEnter={e=>e.currentTarget.style.background="#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
          <div style={{fontSize:14,fontWeight:500,textAlign:"center",marginBottom:6}}>{MO[mi]}</div>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:10}}><thead><tr>{DAYS_M.map((d,i)=><th key={i} style={{padding:2,color:"#70757a",fontWeight:500}}>{d}</th>)}</tr></thead>
            <tbody>{grid.map((r,ri)=><tr key={ri}>{r.map((c,ci)=>{const ist=sd(c.dt,today);const ds=fd(c.dt);const has=events.some(e=>e.date===ds&&enIds.has(e.cid));
              return(<td key={ci} style={{textAlign:"center",padding:1}}><div style={{width:20,height:20,lineHeight:"20px",borderRadius:"50%",margin:"0 auto",fontSize:10,
                color:!c.c?"#ccc":ist?"#fff":"#3c4043",background:ist?"#1a73e8":"transparent",fontWeight:has&&!ist?700:400}}>{c.d}</div></td>)})}</tr>)}</tbody></table>
        </div>)})}
    </div></div>);
}

// Agenda View
function AgendaV({cur,events,cals}){const enIds=new Set(cals.filter(c=>c.on).map(c=>c.id));
  const sorted=[...events].filter(e=>enIds.has(e.cid)&&e.date>=fd(cur)).sort((a,b)=>a.date.localeCompare(b.date)||a.st.localeCompare(b.st)).slice(0,80);
  const grp={};sorted.forEach(e=>{if(!grp[e.date])grp[e.date]=[];grp[e.date].push(e)});
  return(<div style={{flex:1,overflow:"auto",padding:"8px 24px"}}>
    {!Object.keys(grp).length&&<div style={{textAlign:"center",padding:80,color:"#70757a"}}><div style={{marginBottom:12}}><I p={IC.cal} s={48} c="#dadce0"/></div><div style={{fontSize:16}}>Nessun evento in programma</div></div>}
    {Object.entries(grp).map(([date,evts])=>{const d=pd(date);const ist=sd(d,new Date());
      return(<div key={date} style={{borderBottom:"1px solid #ebebeb"}}>
        <div style={{display:"flex",gap:16,padding:"10px 0"}}>
          <div style={{width:70,flexShrink:0,textAlign:"right"}}><div style={{fontSize:11,color:ist?"#1a73e8":"#70757a",textTransform:"uppercase",fontWeight:500}}>{DAYS_S[d.getDay()]}</div>
            <div style={{fontSize:26,color:ist?"#1a73e8":"#3c4043"}}>{d.getDate()}</div><div style={{fontSize:11,color:"#70757a"}}>{MO_S[d.getMonth()]}</div></div>
          <div style={{flex:1}}>{evts.map(ev=><div key={ev.id} style={{display:"flex",alignItems:"center",gap:12,padding:"6px 12px",borderRadius:8,cursor:"pointer"}}
            onMouseEnter={e=>e.currentTarget.style.background="#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
            <div style={{width:12,height:12,borderRadius:ev.ad?3:"50%",background:ev.color,flexShrink:0}}/><div style={{flex:1}}>
              <div style={{fontSize:14,fontWeight:500,color:"#3c4043"}}>{ev.title}</div>
              <div style={{fontSize:12,color:"#70757a"}}>{ev.ad?"Tutto il giorno":`${ev.st} – ${ev.et}`}{ev.loc?` · ${ev.loc}`:""}</div></div></div>)}</div>
        </div></div>)})}
  </div>);
}

// ═══════════════════════════════════════════════════════════════
// SETTINGS PAGE
// ═══════════════════════════════════════════════════════════════
function SettingsPage({settings,onUpdate,onBack,onImport,onExport,trash,onRestore,onPermDel}){
  const[tab,stab]=useState("general");
  const[impText,simp]=useState("");
  return(<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",background:"#fff"}}>
    <header style={{height:56,display:"flex",alignItems:"center",padding:"0 16px",borderBottom:"1px solid #dadce0",gap:12}}>
      <button onClick={onBack} style={BS} title="Indietro"><I p={IC.back} s={20}/></button>
      <h1 style={{fontSize:20,fontWeight:400,margin:0}}>Impostazioni</h1>
    </header>
    <div style={{flex:1,display:"flex",overflow:"hidden"}}>
      <nav style={{width:200,borderRight:"1px solid #e0e0e0",padding:"8px 0"}}>
        {[{k:"general",l:"Generali"},{k:"display",l:"Visualizzazione"},{k:"import",l:"Importa/Esporta"},{k:"trash",l:"Cestino"},{k:"shortcuts",l:"Scorciatoie"}].map(t=>
          <div key={t.k} onClick={()=>stab(t.k)} style={{padding:"10px 20px",cursor:"pointer",fontSize:14,fontWeight:tab===t.k?500:400,
            color:tab===t.k?"#1a73e8":"#3c4043",background:tab===t.k?"#e8f0fe":"transparent",borderRight:tab===t.k?"3px solid #1a73e8":"3px solid transparent"}}
            onMouseEnter={e=>{if(tab!==t.k)e.currentTarget.style.background="#f1f3f4"}} onMouseLeave={e=>{if(tab!==t.k)e.currentTarget.style.background="transparent"}}>{t.l}</div>)}
      </nav>
      <div style={{flex:1,overflow:"auto",padding:24,maxWidth:600}}>
        {tab==="general"&&<div>
          <h2 style={{fontSize:16,fontWeight:500,marginBottom:16}}>Generali</h2>
          <Opt label="Fuso orario"><select value={settings.tz} onChange={e=>onUpdate("tz",e.target.value)} style={INP}><option>GMT+01</option><option>GMT+00</option><option>GMT+02</option><option>GMT-05</option></select></Opt>
          <Opt label="Primo giorno settimana"><select value={settings.weekStart} onChange={e=>onUpdate("weekStart",+e.target.value)} style={INP}><option value={0}>Domenica</option><option value={1}>Lunedì</option></select></Opt>
          <Opt label="Vista predefinita"><select value={settings.defaultView} onChange={e=>onUpdate("defaultView",e.target.value)} style={INP}>{VIEWS.map(v=><option key={v} value={v}>{v}</option>)}</select></Opt>
          <Opt label="Durata predefinita (min)"><select value={settings.defaultDur} onChange={e=>onUpdate("defaultDur",+e.target.value)} style={INP}><option value={15}>15</option><option value={30}>30</option><option value={60}>60</option><option value={90}>90</option><option value={120}>120</option></select></Opt>
          <Opt label="Promemoria predefinito"><select value={settings.defaultReminder} onChange={e=>onUpdate("defaultReminder",+e.target.value)} style={INP}>{REMINDERS.map(r=><option key={r.v} value={r.v}>{r.l}</option>)}</select></Opt>
        </div>}
        {tab==="display"&&<div>
          <h2 style={{fontSize:16,fontWeight:500,marginBottom:16}}>Visualizzazione</h2>
          <Opt label="Tema scuro"><input type="checkbox" checked={settings.dark} onChange={e=>onUpdate("dark",e.target.checked)} style={{accentColor:"#1a73e8"}}/></Opt>
          <Opt label="Mostra numeri settimana"><input type="checkbox" checked={settings.showWeekNums} onChange={e=>onUpdate("showWeekNums",e.target.checked)} style={{accentColor:"#1a73e8"}}/></Opt>
          <Opt label="Riduci animazioni"><input type="checkbox" checked={settings.reducedMotion} onChange={e=>onUpdate("reducedMotion",e.target.checked)} style={{accentColor:"#1a73e8"}}/></Opt>
          <Opt label="Densità"><select value={settings.density} onChange={e=>onUpdate("density",e.target.value)} style={INP}><option value="compact">Compatta</option><option value="normal">Normale</option><option value="comfortable">Confortevole</option></select></Opt>
        </div>}
        {tab==="import"&&<div>
          <h2 style={{fontSize:16,fontWeight:500,marginBottom:16}}>Importa / Esporta</h2>
          <div style={{marginBottom:20}}>
            <h3 style={{fontSize:14,fontWeight:500,marginBottom:8}}>Esporta calendario (ICS)</h3>
            <button onClick={onExport} style={{...BT,background:"#1a73e8",color:"#fff",display:"flex",alignItems:"center",gap:8}}><I p={IC.exp} s={16} c="#fff"/>Esporta tutti gli eventi</button>
          </div>
          <div>
            <h3 style={{fontSize:14,fontWeight:500,marginBottom:8}}>Importa da ICS</h3>
            <textarea value={impText} onChange={e=>simp(e.target.value)} placeholder="Incolla qui il contenuto del file .ics..." rows={6} style={{...INP,width:"100%",resize:"vertical",fontFamily:"monospace",fontSize:12,marginBottom:8}}/>
            <button onClick={()=>{if(impText.trim()){onImport(impText);simp("")}}} style={{...BT,background:"#1a73e8",color:"#fff",display:"flex",alignItems:"center",gap:8}} disabled={!impText.trim()}><I p={IC.imp} s={16} c="#fff"/>Importa</button>
          </div>
        </div>}
        {tab==="trash"&&<div>
          <h2 style={{fontSize:16,fontWeight:500,marginBottom:16}}>Cestino ({trash.length} eventi)</h2>
          {!trash.length&&<div style={{color:"#70757a",padding:20}}>Il cestino è vuoto</div>}
          {trash.map(ev=><div key={ev.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 12px",borderBottom:"1px solid #ebebeb"}}>
            <div><div style={{fontSize:14,fontWeight:500}}>{ev.title}</div><div style={{fontSize:12,color:"#70757a"}}>{ev.date} · {ev.ad?"Tutto il giorno":`${ev.st} – ${ev.et}`}</div></div>
            <div style={{display:"flex",gap:4}}>
              <button onClick={()=>onRestore(ev)} style={{...BT,color:"#1a73e8",fontSize:13}} title="Ripristina"><I p={IC.rest} s={16} c="#1a73e8"/></button>
              <button onClick={()=>onPermDel(ev.id)} style={{...BT,color:"#d50000",fontSize:13}} title="Elimina definitivamente"><I p={IC.del} s={16} c="#d50000"/></button>
            </div>
          </div>)}
        </div>}
        {tab==="shortcuts"&&<div>
          <h2 style={{fontSize:16,fontWeight:500,marginBottom:16}}>Scorciatoie da tastiera</h2>
          {[["T","Vai a Oggi"],["D","Vista Giorno"],["W","Vista Settimana"],["M","Vista Mese"],["Y","Vista Anno"],["A","Vista Agenda"],["C","Crea evento"],["/","Cerca"],["Ctrl+Z","Annulla"],["Ctrl+Shift+Z","Ripristina"],["P","Stampa"],["Esc","Chiudi popup"]].map(([k,l])=>
            <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid #f1f3f4"}}>
              <span style={{fontSize:14,color:"#3c4043"}}>{l}</span>
              <kbd style={{background:"#f1f3f4",padding:"2px 8px",borderRadius:4,fontSize:13,fontFamily:"monospace",border:"1px solid #dadce0"}}>{k}</kbd>
            </div>)}
        </div>}
      </div>
    </div>
  </div>);
}
const Opt=({label,children})=><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid #f1f3f4"}}><span style={{fontSize:14}}>{label}</span><div>{children}</div></div>;

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function MyCalendar(){
  const[cur,scur]=useState(new Date());
  const[view,sview]=useState("Settimana");
  const[page,spage]=useState("cal");
  const[sb,ssb]=useState(true);
  const[evs,sevs]=useState([]);
  const[cals,scals]=useState([...DEF_CALS]);
  const[settings,sset]=useState({...DEF_SET});
  const[trash,strash]=useState([]);
  const[modal,smodal]=useState({o:false,d:null});
  const[popup,spopup]=useState(null);
  const[ctxM,sctxM]=useState(null);
  const[viewDD,svDD]=useState(false);
  const[search,ssearch]=useState({o:false,q:""});
  const[toast,stoast]=useState(null);
  const[undoStack,sundo]=useState([]);
  const[redoStack,sredo]=useState([]);
  const[loaded,sloaded]=useState(false);
  const[rPanel,srPanel]=useState(null);

  // Load
  useEffect(()=>{
    const e=ld(SK,null);const c=ld(SC,null);const s=ld(SS,null);const t=ld(ST,null);
    sevs(e||samples());if(c)scals(c);if(s)sset(p=>({...p,...s}));if(t)strash(t);sloaded(true);
  },[]);

  // Save
  useEffect(()=>{if(loaded)sv(SK,evs)},[evs,loaded]);
  useEffect(()=>{if(loaded)sv(SC,cals)},[cals,loaded]);
  useEffect(()=>{if(loaded)sv(SS,settings)},[settings,loaded]);
  useEffect(()=>{if(loaded)sv(ST,trash)},[trash,loaded]);

  // Expand recurring
  const expanded=useMemo(()=>{const rs=ad(cur,-90),re=ad(cur,365);return evs.flatMap(e=>expandRec(e,rs,re))},[evs,cur]);
  const filtered=search.q?expanded.filter(e=>e.title.toLowerCase().includes(search.q.toLowerCase())||e.desc?.toLowerCase().includes(search.q.toLowerCase())||e.loc?.toLowerCase().includes(search.q.toLowerCase())):expanded;
  const weekSt=useMemo(()=>ws(cur),[cur]);

  // Undo
  const pushUndo=prev=>{sundo(p=>[...p.slice(-20),prev]);sredo([])};

  // CRUD
  const saveEv=d=>{pushUndo([...evs]);sevs(p=>{const i=p.findIndex(e=>e.id===d.id);if(i>=0){const n=[...p];n[i]=d;return n}return[...p,d]});stoast({msg:"Evento salvato",action:"Annulla",fn:()=>undo()})};
  const delEv=id=>{const ev=evs.find(e=>e.id===id);if(ev){pushUndo([...evs]);strash(p=>[...p,ev]);sevs(p=>p.filter(e=>e.id!==id));spopup(null);stoast({msg:"Evento nel cestino",action:"Annulla",fn:()=>undo()})}};
  const dupEv=ev=>{const base=evs.find(e=>e.id===(ev.bid||ev.id));if(base){const n={...base,id:Date.now().toString()+Math.random().toString(36).slice(2,5),title:base.title+" (copia)"};pushUndo([...evs]);sevs(p=>[...p,n]);spopup(null);stoast({msg:"Evento duplicato"})}};

  const moveEv=(id,newDate,newSt,newEt)=>{spopup(null);pushUndo([...evs]);sevs(p=>p.map(e=>e.id===id?{...e,date:newDate,st:newSt,et:newEt}:e));stoast({msg:"Evento spostato",action:"Annulla",fn:()=>undo()})};
  const resizeEv=(id,newEt)=>{pushUndo([...evs]);sevs(p=>p.map(e=>e.id===id?{...e,et:newEt}:e));stoast({msg:"Durata modificata",action:"Annulla",fn:()=>undo()})};

  const undo=()=>{if(undoStack.length){const prev=undoStack[undoStack.length-1];sredo(p=>[...p,[...evs]]);sevs(prev);sundo(p=>p.slice(0,-1));stoast({msg:"Azione annullata"})}};
  const redo=()=>{if(redoStack.length){const next=redoStack[redoStack.length-1];sundo(p=>[...p,[...evs]]);sevs(next);sredo(p=>p.slice(0,-1));stoast({msg:"Azione ripristinata"})}};

  const nav=dir=>{const d=cd(cur);const map={Giorno:1,Settimana:7,Mese:0,"4 Giorni":4,Anno:0,Agenda:7};
    if(view==="Mese")d.setMonth(d.getMonth()+dir);else if(view==="Anno")d.setFullYear(d.getFullYear()+dir);else d.setDate(d.getDate()+dir*(map[view]||7));scur(d)};

  const getTitle=()=>{if(view==="Anno")return cur.getFullYear().toString();if(view==="Mese")return`${MO[cur.getMonth()]} ${cur.getFullYear()}`;
    if(view==="Giorno")return`${cur.getDate()} ${MO[cur.getMonth()]} ${cur.getFullYear()}`;
    const w=ws(cur),we=ad(w,view==="4 Giorni"?3:6);if(w.getMonth()===we.getMonth())return`${MO[w.getMonth()]} ${w.getFullYear()}`;
    return`${MO[w.getMonth()]} – ${MO[we.getMonth()]} ${w.getFullYear()}`};

  const openCreate=(ds,h=9,sm=0,eh=null,em=null)=>{spopup(null);sctxM(null);
    smodal({o:true,d:{date:ds,st:mt(h*60+sm),et:mt(eh!=null?(eh*60+em):((h+1)*60)),color:"#1a73e8",cid:"c1"}})};
  const openEdit=ev=>{spopup(null);sctxM(null);const base=evs.find(e=>e.id===(ev.bid||ev.id));smodal({o:true,d:base||ev})};
  const handleCtx=(ev,e)=>{e.preventDefault();sctxM({pos:{x:e.clientX,y:e.clientY},items:[
    {label:"Modifica",icon:IC.ed,fn:()=>openEdit(ev)},{label:"Duplica",icon:IC.copy,fn:()=>dupEv(ev)},{sep:true},
    {label:"Elimina",icon:IC.del,fn:()=>delEv(ev.bid||ev.id),danger:true}]})};

  const toggleCal=id=>scals(p=>p.map(c=>c.id===id?{...c,on:!c.on}:c));
  const calCol=(id,h)=>scals(p=>p.map(c=>c.id===id?{...c,color:h}:c));
  const switchDay=d=>{scur(d);sview("Giorno")};

  // Import/Export
  const doExport=()=>{const ics=toICS(evs);const blob=new Blob([ics],{type:"text/calendar"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="mycalendar.ics";a.click();URL.revokeObjectURL(url);stoast({msg:"Calendario esportato!"})};
  const doImport=text=>{const imported=parseICS(text);if(imported.length){pushUndo([...evs]);sevs(p=>[...p,...imported]);stoast({msg:`${imported.length} eventi importati`})}else stoast({msg:"Nessun evento trovato nel file"})};

  // Print
  const doPrint=()=>window.print();

  // Keyboard
  useEffect(()=>{const h=e=>{
    if(modal.o)return;
    const k=e.key.toLowerCase();
    if(e.ctrlKey&&k==="z"&&!e.shiftKey){e.preventDefault();undo()}
    if(e.ctrlKey&&e.shiftKey&&k==="z"){e.preventDefault();redo()}
    if(!search.o){
      if(k==="t"){e.preventDefault();scur(new Date())} if(k==="d")sview("Giorno"); if(k==="w")sview("Settimana");
      if(k==="m")sview("Mese"); if(k==="y")sview("Anno"); if(k==="a")sview("Agenda");
      if(k==="c"){e.preventDefault();openCreate(fd(new Date()),new Date().getHours()+1)}
      if(k==="/"){e.preventDefault();ssearch({o:true,q:""})} if(k==="p"&&!e.ctrlKey){e.preventDefault();doPrint()}
    }
    if(k==="escape"){spopup(null);sctxM(null);ssearch({o:false,q:""})}
  };window.addEventListener("keydown",h);return()=>window.removeEventListener("keydown",h)},[modal.o,search.o,undoStack,redoStack,evs]);

  // Settings page
  if(page==="settings")return(<SettingsPage settings={settings} onUpdate={(k,v)=>sset(p=>({...p,[k]:v}))} onBack={()=>spage("cal")}
    onExport={doExport} onImport={doImport} trash={trash} onRestore={ev=>{strash(p=>p.filter(e=>e.id!==ev.id));sevs(p=>[...p,ev]);stoast({msg:"Evento ripristinato"})}}
    onPermDel={id=>{strash(p=>p.filter(e=>e.id!==id));stoast({msg:"Eliminato definitivamente"})}}/>);

  // ═══ CALENDAR PAGE ═══
  return(
    <div style={{fontFamily:"'Google Sans','Product Sans','Roboto',sans-serif",height:"100vh",display:"flex",flexDirection:"column",background:settings.dark?"#1e1e1e":"#fff",color:settings.dark?"#e8eaed":"#3c4043",overflow:"hidden",fontSize:14}}>

      {/* ═══ NAV ═══ */}
      <header style={{height:64,display:"flex",alignItems:"center",padding:"0 8px",borderBottom:`1px solid ${settings.dark?"#333":"#dadce0"}`,flexShrink:0,gap:2,background:settings.dark?"#2d2d2d":"#fff",zIndex:50}}>
        <button onClick={()=>ssb(!sb)} style={BS} title="Menu principale"><I p={IC.menu} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <div style={{display:"flex",alignItems:"center",gap:8,padding:"0 8px",cursor:"pointer"}} onClick={()=>scur(new Date())}>
          <div style={{width:40,height:40,borderRadius:10,border:`1px solid ${settings.dark?"#555":"#dadce0"}`,display:"flex",alignItems:"center",justifyContent:"center",position:"relative",overflow:"hidden",flexShrink:0,background:settings.dark?"#333":"#fff"}}>
            <div style={{position:"absolute",top:0,left:0,right:0,height:12,background:"#ea4335",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <span style={{fontSize:7,color:"#fff",fontWeight:700,textTransform:"uppercase"}}>{MO_S[new Date().getMonth()]}</span></div>
            <span style={{fontSize:18,fontWeight:500,marginTop:6}}>{new Date().getDate()}</span>
          </div>
          <span style={{fontSize:22,fontWeight:400,whiteSpace:"nowrap"}}>Calendar</span>
        </div>
        <button onClick={()=>scur(new Date())} style={{padding:"6px 16px",border:`1px solid ${settings.dark?"#555":"#dadce0"}`,borderRadius:20,background:settings.dark?"#333":"#fff",fontSize:14,fontWeight:500,color:settings.dark?"#e8eaed":"#3c4043",cursor:"pointer",fontFamily:"inherit",marginLeft:4}}
          onMouseEnter={e=>e.currentTarget.style.background=settings.dark?"#444":"#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background=settings.dark?"#333":"#fff"}>Oggi</button>
        <button onClick={()=>nav(-1)} style={BS} title="Indietro"><I p={IC.lt} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <button onClick={()=>nav(1)} style={BS} title="Avanti"><I p={IC.rt} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <h1 style={{fontSize:22,fontWeight:400,margin:0,padding:"0 12px",whiteSpace:"nowrap"}}>{getTitle()}</h1>
        <div style={{flex:1}}/>

        {search.o?(<div style={{display:"flex",alignItems:"center",background:settings.dark?"#333":"#f1f3f4",borderRadius:24,padding:"4px 12px",marginRight:4,width:280}}>
          <I p={IC.sr} s={18} c="#70757a"/><input autoFocus value={search.q} onChange={e=>ssearch({...search,q:e.target.value})} placeholder="Cerca eventi..."
            onKeyDown={e=>{if(e.key==="Escape")ssearch({o:false,q:""})}} style={{border:"none",background:"none",outline:"none",fontSize:14,flex:1,marginLeft:8,color:settings.dark?"#e8eaed":"#3c4043",fontFamily:"inherit"}}/>
          <button onClick={()=>ssearch({o:false,q:""})} style={{...BS,width:24,height:24}} title="Chiudi ricerca"><I p={IC.cl} s={16}/></button>
        </div>):(<button onClick={()=>ssearch({o:true,q:""})} style={BS} title="Cerca (/)"><I p={IC.sr} c={settings.dark?"#e8eaed":"#5f6368"}/></button>)}

        <button onClick={doPrint} style={BS} title="Stampa (P)"><I p={IC.print} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <button onClick={undo} disabled={!undoStack.length} aria-disabled={!undoStack.length} style={{...BS,opacity:undoStack.length?.9:.3,cursor:undoStack.length?'pointer':'default',pointerEvents:undoStack.length?'auto':'none'}} title="Annulla (Ctrl+Z)"><I p={IC.undo} s={18} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <button onClick={redo} disabled={!redoStack.length} aria-disabled={!redoStack.length} style={{...BS,opacity:redoStack.length?.9:.3,cursor:redoStack.length?'pointer':'default',pointerEvents:redoStack.length?'auto':'none'}} title="Ripristina (Ctrl+Shift+Z)"><I p={IC.redo} s={18} c={settings.dark?"#e8eaed":"#5f6368"}/></button>
        <button onClick={()=>spage("settings")} style={BS} title="Impostazioni"><I p={IC.st} c={settings.dark?"#e8eaed":"#5f6368"}/></button>

        <div style={{position:"relative",marginLeft:4}}>
          <button onClick={()=>svDD(!viewDD)} aria-haspopup="listbox" aria-expanded={viewDD} aria-label={`Vista: ${view}`} style={{padding:"6px 12px",border:`1px solid ${settings.dark?"#555":"#dadce0"}`,borderRadius:20,background:settings.dark?"#333":"#fff",
            fontSize:14,fontWeight:500,color:settings.dark?"#e8eaed":"#3c4043",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:4}}>{view}<I p={IC.dn} s={16}/></button>
          {viewDD&&<><div style={{position:"fixed",inset:0,zIndex:100}} onClick={()=>svDD(false)}/>
            <div style={{position:"absolute",right:0,top:"calc(100% + 4px)",background:settings.dark?"#333":"#fff",borderRadius:8,boxShadow:"0 8px 16px rgba(0,0,0,.2)",zIndex:101,minWidth:160,padding:"4px 0"}}>
              {VIEWS.map(v=><div key={v} onClick={()=>{sview(v);svDD(false)}}
                style={{padding:"8px 16px",cursor:"pointer",fontSize:14,display:"flex",justifyContent:"space-between",
                  background:view===v?(settings.dark?"#1a73e8":"#e8f0fe"):"transparent",color:view===v?"#1a73e8":(settings.dark?"#e8eaed":"#3c4043"),fontWeight:view===v?500:400}}
                onMouseEnter={e=>{if(view!==v)e.currentTarget.style.background=settings.dark?"#444":"#f1f3f4"}}
                onMouseLeave={e=>{e.currentTarget.style.background=view===v?(settings.dark?"#1a73e8":"#e8f0fe"):"transparent"}}>
                {v}<span style={{fontSize:12,color:"#70757a"}}>{({Giorno:"D",Settimana:"W",Mese:"M",Anno:"Y",Agenda:"A","4 Giorni":"X"})[v]}</span></div>)}
            </div></>}
        </div>
      </header>

      {/* ═══ BODY ═══ */}
      <div style={{flex:1,display:"flex",overflow:"hidden"}}>
        {sb&&<aside style={{width:256,borderRight:`1px solid ${settings.dark?"#333":"#dadce0"}`,overflow:"auto",flexShrink:0,background:settings.dark?"#2d2d2d":"#fff",display:"flex",flexDirection:"column"}}>
          <div style={{padding:"12px 12px 8px"}}>
            <button onClick={()=>openCreate(fd(new Date()),new Date().getHours()+1)}
              style={{display:"flex",alignItems:"center",gap:8,padding:"0 24px 0 8px",height:48,border:"none",borderRadius:24,cursor:"pointer",
                boxShadow:"0 1px 3px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.24)",background:settings.dark?"#333":"#fff",fontSize:14,fontWeight:500,color:settings.dark?"#e8eaed":"#3c4043",fontFamily:"inherit"}}
              onMouseEnter={e=>e.currentTarget.style.boxShadow="0 4px 8px rgba(0,0,0,.3)"} onMouseLeave={e=>e.currentTarget.style.boxShadow="0 1px 3px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.24)"}>
              <svg width={28} height={28} viewBox="0 0 36 36"><path d="M28 16h-8V8h-4v8H8v4h8v8h4v-8h8z" fill="#1a73e8"/></svg>Crea
            </button>
          </div>
          <MiniCal cur={cur} onSel={d=>{scur(d);if(view==="Anno")sview("Mese")}} wk={view==="Settimana"?weekSt:null}/>
          <div style={{height:1,background:settings.dark?"#444":"#dadce0",margin:"4px 16px"}}/>
          <CalSec title="I miei calendari" cals={cals.filter(c=>c.t==="mine")} onTog={toggleCal} onCol={calCol}/>
          <CalSec title="Altri calendari" cals={cals.filter(c=>c.t==="other")} onTog={toggleCal} onCol={calCol}/>
          <div style={{flex:1}}/>
          <div style={{padding:"6px 12px",borderTop:`1px solid ${settings.dark?"#444":"#ebebeb"}`}}>
            <button onClick={()=>spage("settings")} style={{background:"none",border:"none",cursor:"pointer",fontSize:12,color:"#70757a",display:"flex",alignItems:"center",gap:6,padding:"4px",fontFamily:"inherit",width:"100%",borderRadius:6}}
              onMouseEnter={e=>e.currentTarget.style.background=settings.dark?"#3c3c3c":"#f1f3f4"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <I p={IC.st} s={14} c="#9aa0a6"/>Scorciatoie da tastiera
            </button>
          </div>
        </aside>}

        <main style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          {view==="Settimana"&&<WeekV wk={weekSt} events={filtered} cals={cals} onCell={openCreate} onEvt={(ev,e)=>spopup({ev,pos:{x:e.clientX,y:e.clientY}})} onCtx={handleCtx} onMove={moveEv} onResize={resizeEv} onDay={switchDay}/>}
          {view==="Giorno"&&<DayV date={cur} events={filtered} cals={cals} onCell={openCreate} onEvt={(ev,e)=>spopup({ev,pos:{x:e.clientX,y:e.clientY}})} onCtx={handleCtx} onMove={moveEv} onResize={resizeEv} onDay={switchDay}/>}
          {view==="4 Giorni"&&<FourV date={cur} events={filtered} cals={cals} onCell={openCreate} onEvt={(ev,e)=>spopup({ev,pos:{x:e.clientX,y:e.clientY}})} onCtx={handleCtx} onMove={moveEv} onResize={resizeEv} onDay={switchDay}/>}
          {view==="Mese"&&<MonthV cur={cur} events={filtered} cals={cals} onCell={openCreate} onEvt={(ev,e)=>spopup({ev,pos:{x:e.clientX,y:e.clientY}})} onCtx={handleCtx} onDay={switchDay} onMove={moveEv}/>}
          {view==="Anno"&&<YearV cur={cur} events={filtered} cals={cals} onM={mi=>{scur(new Date(cur.getFullYear(),mi,1));sview("Mese")}}/>}
          {view==="Agenda"&&<AgendaV cur={cur} events={filtered} cals={cals}/>}
        </main>

        <aside style={{width:52,borderLeft:`1px solid ${settings.dark?"#333":"#dadce0"}`,display:"flex",flexDirection:"column",alignItems:"center",paddingTop:8,gap:4,flexShrink:0,background:settings.dark?"#2d2d2d":"#fff"}}>
          {[{l:"Keep",p:IC.keep},{l:"Tasks",p:IC.task},{l:"Contatti",p:IC.contact},{l:"Maps",p:IC.map}].map(a=><button key={a.l}
            onClick={()=>srPanel(rPanel===a.l?null:a.l)}
            style={{...BS,width:36,height:36,background:rPanel===a.l?(settings.dark?"#394457":"#d3e3fd"):"transparent",borderRadius:20}}
            title={a.l} aria-label={a.l}
            onMouseEnter={e=>{if(rPanel!==a.l)e.currentTarget.style.background=settings.dark?"#3c3c3c":"#f1f3f4"}}
            onMouseLeave={e=>{if(rPanel!==a.l)e.currentTarget.style.background="transparent"}}>
            <I p={a.p} s={18} c={rPanel===a.l?"#1a73e8":(settings.dark?"#9aa0a6":"#5f6368")}/></button>)}
        </aside>
        {rPanel&&<aside style={{width:280,borderLeft:`1px solid ${settings.dark?"#333":"#dadce0"}`,flexShrink:0,background:settings.dark?"#2d2d2d":"#fff",display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 16px",borderBottom:`1px solid ${settings.dark?"#333":"#ebebeb"}`}}>
            <span style={{fontSize:16,fontWeight:500}}>{rPanel}</span>
            <button onClick={()=>srPanel(null)} style={BS} title="Chiudi"><I p={IC.cl} s={18} c={settings.dark?"#9aa0a6":"#5f6368"}/></button>
          </div>
          <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:24,color:"#70757a",fontSize:13,textAlign:"center"}}>
            {rPanel==="Keep"&&"Le tue note di Google Keep appariranno qui."}
            {rPanel==="Tasks"&&"Le tue attività di Google Tasks appariranno qui."}
            {rPanel==="Contatti"&&"I tuoi contatti appariranno qui."}
            {rPanel==="Maps"&&"Le informazioni sulla mappa appariranno qui."}
          </div>
        </aside>}
      </div>

      <EvModal open={modal.o} onClose={()=>smodal({o:false,d:null})} onSave={saveEv} onDel={delEv} data={modal.d} cals={cals}/>
      {popup&&<EvPop ev={popup.ev} pos={popup.pos} onClose={()=>spopup(null)} onEdit={openEdit} onDel={delEv} onDup={dupEv}/>}
      {ctxM&&<CtxMenu pos={ctxM.pos} items={ctxM.items} onClose={()=>sctxM(null)}/>}
      {toast&&<Toast msg={toast.msg} action={toast.action} onAction={toast.fn} onClose={()=>stoast(null)}/>}

      <style>{`
        @keyframes slideUp{from{transform:translateX(-50%) translateY(20px);opacity:0}to{transform:translateX(-50%) translateY(0);opacity:1}}
        @media print{header,aside{display:none!important}main{overflow:visible!important}}
        *::-webkit-scrollbar{width:8px;height:8px}
        *::-webkit-scrollbar-thumb{background:#dadce0;border-radius:4px}
        *::-webkit-scrollbar-thumb:hover{background:#bbb}
      `}</style>
    </div>
  );
}
