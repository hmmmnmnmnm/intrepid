(()=>{
 const get=id=>document.getElementById(id),time=get('duration'),boost=get('boost')
 function update(){
   const t=time.valueAsNumber,v=STUDY.pursuit('r11',t,boost.checked),s=STUDY.pursuit('intrepid',t)
   get('elapsed').textContent=t+' s'
   get('order').textContent=boost.checked?'11 g for '+Math.min(120,t)+' seconds'+(t>120?', then 10 g for '+(t-120)+' seconds.':'.'):'Continuous feed only. Hold 10 g.'
   get('lead').textContent=(v.km-s.km).toFixed(2)+' km'
   get('numbers').innerHTML=[
     ['Initial','first','g'],['Speed gain','dv','km/s'],['Travel','km','km'],['Spent','tonnes','t'],['Braking','stopSeconds','s'],['Left after stop','stopLeft','t'],['Both burns','twh','TWh',3]
   ].map(([label,k,unit,d=2])=>'<tr><th scope="row">'+label+'</th>'+[v,s].map(p=>'<td>'+p[k].toFixed(d)+' '+unit+'</td>').join('')+'</tr>').join('')
 }
 time.oninput=boost.onchange=update;update()
})()
