needLogin().then(me=>{$('#un').textContent=me.name;$('#em').textContent=me.email});
$('#f').onsubmit=async e=>{e.preventDefault();const m=$('#msg');m.style.color='';
  if($('#n').value!==$('#r').value){m.textContent='New passwords do not match';return}
  try{await api('/api/password','POST',{current:$('#c').value,password:$('#n').value});e.target.reset();m.style.color='green';m.textContent='Password changed ✓'}catch(x){m.textContent=x.message}};
