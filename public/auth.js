api('/api/me').then(()=>location.href='home.html',()=>{});
$('#f').onsubmit=async e=>{e.preventDefault();const f=e.target;try{await api('/api/login','POST',{name:f.user.value,password:f.password.value});location.href='home.html'}catch(x){$('#err').textContent=x.message}};
