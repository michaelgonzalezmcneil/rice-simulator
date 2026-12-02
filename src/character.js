const hair={Espresso:'#35271f',Black:'#181921',Chestnut:'#664430',Auburn:'#8e5237',Honey:'#be8950',Blond:'#e4bb72',Copper:'#ad5639',Silver:'#bec0c4',Rose:'#dc96af',Blue:'#557bb8'};
const colors={Navy:'#304b78',Ivory:'#f3efe4',Ink:'#282b35',Heather:'#89909a',Cardinal:'#a03644',Pine:'#38694f',Gold:'#d9ae4b',Orange:'#c66c45',Plum:'#75568c',Sky:'#84b5cf',Pink:'#dfa3b7',Umber:'#685447'};
const defaults={name:'',body:'Male',top:'Hoodie',hair:hair.Espresso,color:colors.Navy};
const options={body:{Male:'Male',Female:'Female'},top:{Hoodie:'Hoodie','T-shirt':'T-shirt'},hair,color:colors};
const key='rice-character-v1';

export function characterEditor(player,done){
  const form=document.getElementById('character'),name=document.getElementById('character-name');
  let saved={...defaults};
  try{
    const old=JSON.parse(localStorage.getItem(key))??{};
    for(const [field,choices] of Object.entries(options)){
      if(Object.values(choices).includes(old[field]))saved[field]=old[field];
    }
    if(typeof old.name==='string')saved.name=old.name.slice(0,24);
  }catch{}
  function showName(){
    const tag=document.getElementById('player-name');
    tag.textContent=saved.name;tag.hidden=!saved.name;
  }
  let draft;
  function preview(profile){
    draft={...profile};name.value=draft.name;
    for(const input of form.querySelectorAll('input[type=radio]'))input.checked=draft[input.name]===input.value;
    player.dress(draft);
  }
  for(const [field,choices] of Object.entries(options)){
    const row=document.getElementById(field+'-choices');
    for(const [label,value] of Object.entries(choices)){
      const wrap=document.createElement('label'),radio=document.createElement('input');
      radio.type='radio';radio.name=field;radio.value=value;radio.setAttribute('aria-label',label);
      wrap.append(radio);
      if(value.startsWith('#')){
        wrap.className='swatch';wrap.style.setProperty('--swatch',value);wrap.title=label;
      }else{wrap.className='choice';wrap.append(label);}
      row.append(wrap);
    }
  }
  form.onchange=event=>{
    if(event.target.type==='radio'){draft[event.target.name]=event.target.value;player.dress(draft);}
  };
  document.getElementById('reset-look').onclick=()=>preview(defaults);
  form.onsubmit=event=>{
    event.preventDefault();saved={...draft,name:name.value.trim()};
    try{localStorage.setItem(key,JSON.stringify(saved));}catch{}
    showName();done();
  };
  preview(saved);showName();
  return ()=>preview(saved);
}
