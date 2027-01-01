/* R12. MW for heat, GW and GWh for electrical loads. Mass in t except for rods in kg.
   Uses the fictional Intrepid 2149 gain and electrical conversion rules. */
(function(root){
'use strict';
const g=9.80665, eta=.99999999, kgGWh=3.6e12/(299792458**2*eta),sigma=5.670374419e-8;
const delta={'Two further converter installations':38,'Jackets, fittings and isolation':19,'Torch feed and switching':15,'Extra structural allowance':24,'Thermal storage medium':40,'Circulation, radiating skins and lift':26};
const dry=1878+Object.values(delta).reduce((a,b)=>a+b);
const profiles={
  r11:{name:'Vigilant R12',dry,prop:1120,rods:4.42*4,torch:1200,cap:1800,mn:320,watch:22,cruise:18},
  r9:{name:'Vigilant R9',dry:1878,prop:672,rods:8.84,torch:360,cap:900,mn:320,watch:22,cruise:18},
  intrepid:{name:'Intrepid SC-07',dry:1027.082,prop:1115.14,rods:10.4,torch:360,cap:900,mn:200,watch:12,cruise:10}
};
const shift=5+Math.sqrt(25+1e5/g),equiv=shift-16/116*(40/3);
const hours=(m,p,h=1200)=>2*100*.8*h*1e9*(1/(m-p)-1/m)/(1e3*g*g*3600);
const burn=(m,h,a,p)=>1/(1/m+(a*g)**2*h*3.6e6/(160*p*1e9));
const defaultLoads={shield:200,beam:100,em:110,rails:90};
function flight(k='r11',options={}){
 const q={...profiles[k],...options},scout=k==='intrepid',old=k==='r9';
 const passage=!!q.passage,turn=shift/3600;
 const phases=passage?[['Outbound',37.75,37.5,6,0,0,0],['Arrival',37.75,37.5,6,0,0,0]]:
   [['Outbound',24,24,0,0,0,0],['Arrival',3,0,9,2,0,0],['Watch I',18,0,0,4,1,0],['Watch II',18,0,0,4,0,scout||q.top===false?0:1],
   ['Recovery',3,0,9,2,0,0],['Return',24,24,0,0,0,0]];
 const wet=q.dry+q.prop,one=hours(wet,.8*q.prop,q.torch),peak=wet*g*Math.sqrt(116)/1000;
 let m=wet,energy=0,ledger=[],shiftMN=0,fromShift=0,maxGW=0,mins=Infinity;
 for(let [label,days,j,b,d,f,c] of phases){
   const h=24*days,t=f*turn,softer=q.mixed&&b===9?6:0;
   const rest=h-b-d-t,service=passage?(scout?10:20):(j?q.cruise:q.watch);
   const defence=old?320:500,shiftP=old?540:q.torch;
   if(rest<j*24-1e-8||rest<48*c)throw Error('overlap');
   // During the 106 s shift R12 fires for 60 s and holds only shields for the balance.
   const holdback=k==='r11'&&f?(shift-60)/3600*(500-200):0;
   const step=100*j*24+rest*service+b*(q.torch+40)+d*540+t*(shiftP+defence+40)+c*14400-holdback;
   const p0=m;energy+=step;
   m=burn(burn(m,b-softer,1,q.torch),softer,.75,q.torch);
   if(f){
     const before=m;
     shiftMN=m*g*(scout?10:Math.sqrt(116))/1000;
     m=burn(m,scout?turn:equiv/3600,scout?10:Math.sqrt(116),shiftP);
     fromShift=before-m;
   }
   const power=Math.max(service+(j?100:0),b?q.torch+40:0,d?540:0,t?shiftP+defence+40:0,c?service+300:0);
   maxGW=Math.max(maxGW,power);
   let diamond=q.rods-energy*kgGWh,left=m-q.dry;
   ledger.push({label,days,step,tonnes:p0-m,left,diamond,power,propShare:left/q.prop,rodShare:diamond/q.rods});
   mins=Math.min(mins,left/q.prop,diamond/q.rods);
 }
 const last=ledger.at(-1);const {diamond,left,propShare,rodShare}=last;
 return {q,ledger,one,wet,shiftMN,fromShift,energy,diamond,left,propShare,rodShare,maxGW,
    electricalTWh:(diamond-q.rods*.2)/kgGWh/1000,combatHours:(diamond-q.rods*.2)/kgGWh/540,
    oneRemaining:hours(m,left-.2*q.prop,q.torch),earliest:Math.max(0,hours(wet,wet-q.mn*1000/(Math.sqrt(116)*g),q.torch)),
    initialG:q.mn*1000/(wet*g),peak,pass:mins>=.2&&maxGW<=q.cap&&shiftMN<=q.mn};
}
function thermal({area=1800,temp=1600,retained=.001,driveLoss=.0005,services=40,torch=1200,defence=500,jump=0,charge=0,eps=.85}={}){
 const pump=12/(.50*300/(1750-300)),cold=12+pump;
 const power=services+torch+defence+jump+charge;
 const converted=power*1000*(1/eta-1);
 const aux=cold+(.002*(services*1000-cold));
 const drive=1000*torch*.20*driveLoss,weapons=1000*defence*retained;
 const field=.5*(jump+charge);
 const waste=converted+aux+drive+weapons+field;
 const sink=area*(eps*sigma*(temp**4-250**4)-300)/1e6;
 const surplus=sink-waste,fill=Math.max(0,-surplus);
 return {pump,converted,aux,drive,weapons,field,power,waste,sink,surplus,fill,
    equilibrium:((waste*1e6/area+300)/(eps*sigma)+250**4)**.25,
    seconds:fill>0?20000/fill:null,tenGJ:fill*.01,flow:waste/0.6};
}
function heatCheck(opts={}){
 const calc=over=>thermal({...opts,...over});
 const standby=calc({services:22,torch:0,defence:0}),jump=calc({services:18,torch:0,defence:0,jump:100});
 const recharge=calc({services:22,torch:0,defence:0,charge:300}),transfer=calc({defence:0}),fire=calc({torch:0}),all=calc({});
 const shield=calc({defence:200});
 const dose=all.tenGJ*6,rest=standby.surplus>0?dose*1000/standby.surplus:null;
 let level=0,peak=0,passes=0;
 for(let i=0;i<720;i++){
    level+=dose;peak=Math.max(peak,level);
    if(level>20)break;
    level=Math.max(0,level-standby.surplus*.09);passes++;
 }
 const shiftPeak=dose+shield.fill*(shift-60)*.001;
 const shiftEnd=Math.max(0,dose-shield.surplus*(shift-60)*.001);
 return {standby,jump,recharge,transfer,fire,all,shield,shiftPeak,shiftEnd,dose,rest,passes,peak,
    watchRecovery:standby.surplus>0?20000/standby.surplus:null,
    limit:Math.max(0,500+all.surplus/(1000*(opts.retained||.001))),
    pass:passes===720&&peak<=20&&shiftPeak<=20&&level<1e-5&&[standby,jump,recharge,transfer].every(r=>r.surplus>=0)};
}
const api={g,kgGWh,delta,dry,profiles,shift,equiv,burn,hours,flight,thermal,heatCheck,defaultLoads};
if(typeof module!=='undefined')module.exports=api;else root.STUDY=api;
})(globalThis);
