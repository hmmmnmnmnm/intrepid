/* R14. MW for heat, GW and GWh for electrical loads. Mass in t except for rods in kg.
   Uses the fictional Intrepid 2149 gain and electrical conversion rules. */
(function(root){
'use strict';
const g=9.80665, eta=.99999999, kgGWh=3.6e12/(299792458**2*eta),sigma=5.670374419e-8;
const delta={'Two further converter installations':38,'Jackets, fittings and isolation':19,'Torch feed and switching':15,'Extra structural allowance':24,'Thermal storage medium':40,'Circulation, radiating skins and lift':26};
Object.assign(delta,{'Remove 60 mixed rounds and launch fittings':-30,'Local plating and command protection':24,
  'Two flooded beds, isolation and standby processor':6,'Four crew, hotel upgrade and stores':6,'Rafts, suits and medical protection':4,'Reinforced torch paths and surge feeds':12});
const dry=1878+Object.values(delta).reduce((a,b)=>a+b);
const profiles={
  r11:{name:'Vigilant R14',dry,prop:1200,rods:4.42*4,torch:1200,cap:1800,mn:320,sprint:360,maxG:11,window:120,watch:22,cruise:18},
  r9:{name:'Vigilant R9',dry:1878,prop:672,rods:8.84,torch:360,cap:900,mn:320,sprint:360,maxG:11,window:120,watch:22,cruise:18},
  intrepid:{name:'Intrepid SC-07',dry:1027.082,prop:1115.14,rods:10.4,torch:360,cap:900,mn:200,watch:12,cruise:10}
};
const shift=5+Math.sqrt(25+1e5/g),reference=10,equiv=shift-16/(reference**2+16)*(40/3);
const fit={crew:10,minimum:8,food:960,maximum:11,rationsKg:2,forward:12,aft:72,strike:48,
  area:48,close:24,anti:12,long:48,baseBeds:1120,boostBeds:[40,40],floor:.2,reference};
function diversion(q,left,acc=10,duration=.5){
 const start=q.dry+left,stop=q.dry+q.prop*.2,after=burn(start,duration,acc,q.torch);
 const need=burn(stop,-duration,acc,q.torch);
 return {left:after-q.dry,margin:after-stop,extra:Math.max(0,need-start),
   power:(q.torch+40-q.watch)*duration,minutes:60*hours(start,start-stop,q.torch)/(acc**2),
   demand:start*g*acc/1000,deltaV:acc*g*duration*3.6};
}
const hours=(m,p,h=1200)=>2*100*.8*h*1e9*(1/(m-p)-1/m)/(1e3*g*g*3600);
const burn=(m,h,a,p)=>1/(1/m+(a*g)**2*h*3.6e6/(160*p*1e9));
const defaultLoads={shield:200,beam:100,em:110,rails:90};
function flight(k='r11',options={}){
 const q={...profiles[k],...options},scout=k==='intrepid',old=k==='r9';
 const forward=q.ahead??(old?10:reference),magnitude=Math.hypot(forward,4);
 const authority=k==='r11'&&q.sprintEnabled!==false&&shift<=q.window&&magnitude<=q.maxG
 const allowed=authority?q.sprint:q.mn
 const eff=shift-16/(magnitude*magnitude)*(40/3);
 const passage=!!q.passage,turn=shift/3600;
 const phases=passage?[['Outbound',37.75,37.5,6,0,0,0],['Arrival',37.75,37.5,6,0,0,0]]:
   [['Outbound',24,24,0,0,0,0],['Arrival',3,0,9,2,0,0],['Watch I',18,0,0,4,1,0],['Watch II',18,0,0,4,0,scout||q.top===false?0:1],
   ['Recovery',3,0,9,2,0,0],['Return',24,24,0,0,0,0]];
 const wet=q.dry+q.prop,one=hours(wet,.8*q.prop,q.torch),peak=wet*g*magnitude/1000;
 let m=wet,energy=0,ledger=[],shiftMN=0,fromShift=0,maxGW=0,mins=Infinity;
 for(let [label,days,j,b,d,f,c] of phases){
   const h=24*days,t=f*turn,softer=q.mixed&&b===9?6:0;
   const rest=h-b-d-t,service=passage?(scout?10:20):(j?q.cruise:q.watch);
   const defence=old?320:500,shiftP=old?540:q.torch;
   if(rest<j*24-1e-8||rest<48*c)throw Error('overlap');
   // During the 106 s shift R14 fires for 60 s and holds only shields for the balance.
   const holdback=k==='r11'&&f?(shift-60)/3600*(500-200):0;
   const step=100*j*24+rest*service+b*(q.torch+40)+d*540+t*(shiftP+defence+40)+c*14400-holdback;
   const p0=m;energy+=step;
   m=burn(burn(m,b-softer,1,q.torch),softer,.75,q.torch);
   if(f){
     const before=m;
     shiftMN=m*g*(scout?forward:magnitude)/1000;
     m=burn(m,scout?turn:eff/3600,scout?forward:magnitude,shiftP);
     fromShift=before-m;
   }
   const power=Math.max(service+(j?100:0),b?q.torch+40:0,d?540:0,t?shiftP+defence+40:0,c?service+300:0);
   maxGW=Math.max(maxGW,power);
   let diamond=q.rods-energy*kgGWh,left=m-q.dry;
   ledger.push({label,days,step,tonnes:p0-m,left,diamond,power,propShare:left/q.prop,rodShare:diamond/q.rods});
   mins=Math.min(mins,left/q.prop,diamond/q.rods);
 }
 const last=ledger.at(-1);const {diamond,left,propShare,rodShare}=last;
 return {q,allowed,authority,forward,ledger,one,wet,shiftMN,fromShift,energy,diamond,left,propShare,rodShare,maxGW,
    electricalTWh:(diamond-q.rods*.2)/kgGWh/1000,combatHours:(diamond-q.rods*.2)/kgGWh/540,
    oneRemaining:hours(m,left-.2*q.prop,q.torch),earliest:Math.max(0,hours(wet,wet-allowed*1000/((scout?forward:magnitude)*g),q.torch)),
    initialG:q.mn*1000/(wet*g),peak,pass:mins>=.2&&maxGW<=q.cap&&shiftMN<=allowed&&(!shiftMN||scout||magnitude<=(authority?q.maxG:10))};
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
// A fixed-thrust interval ends as soon as the governor can hold the ordered g.
function pursuit(key,seconds=120,boost=true){
 const q=profiles[key],amp=boost&&q.window?Math.min(seconds,q.window):0
 let mass=q.dry+q.prop,dv=0,distance=0,first=0
 function leg(dt,force,limit){
   if(!dt)return
   const F=force*1e6,A=g*limit,k=160*q.torch*1e9
   let m=mass*1000
   first||=Math.min(A,F/m)/g
   const mdot=F*F/k,t=Math.max(0,Math.min(dt,(m-F/A)/mdot))
   if(t){
     const end=m-mdot*t,L=Math.log(m/end)
     distance+=dv*t+F/mdot*(t-end*L/mdot)
     dv+=F/mdot*L;m=end
   }
   const rest=dt-t
   distance+=dv*rest+.5*A*rest**2;dv+=A*rest
   mass=burn(m/1e3,rest/3600,limit,q.torch)
 }
 leg(amp,q.sprint,q.maxG);leg(seconds-amp,q.mn,10)
 const F=q.mn*1e6, rate=F*F/(160*q.torch*1e9),critical=F/(g*10)/1000
 const cut=Math.min(mass,Math.max(critical,mass*Math.exp(-dv*rate/F)))
 const before=Math.max(0,(mass-cut)*1000/rate),brake=Math.max(0,dv-F/rate*Math.log(mass/cut))/(g*10)
 const stop=burn(cut,brake/3600,10,q.torch),stopSeconds=before+brake
 return {first,seconds,dv:dv/1000,km:distance/1000,tonnes:q.prop+q.dry-mass,stopSeconds,stopLeft:stop-q.dry,
   twh:(q.torch+40)*(seconds+stopSeconds)/3.6e6,pass:stop>=q.dry+.2*q.prop}
}
const api={pursuit,fit,diversion,g,kgGWh,delta,dry,profiles,shift,equiv,burn,hours,flight,thermal,heatCheck,defaultLoads};
if(typeof module!=='undefined')module.exports=api;else root.STUDY=api;
})(globalThis);
