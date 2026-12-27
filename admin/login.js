(() => {
  const el = id => document.getElementById(id);
  const email = el('email'), code = el('code'), submit = el('submit'), back = el('back');
  let verifying = false, busy = false;
  function showStep(next) {
    verifying = next;
    el('title').textContent = next ? 'Revisa tu correo' : 'Panel de administración';
    el('description').textContent = next
      ? 'Si el correo coincide con la cuenta del propietario, recibirás un código. Introdúcelo aquí en los próximos 10 minutos.'
      : 'Gestiona la lista de espera, consulta las estadísticas y envía novedades a tu comunidad.';
    el('address').hidden = email.disabled = next;
    el('verification').hidden = code.disabled = back.hidden = !next;
    el('note').textContent = next
      ? '¿No lo ves? Revisa el correo no deseado. Espera al menos un minuto antes de solicitar otro código.'
      : 'Solo el propietario puede recibir el código de acceso. Caduca en 10 minutos.';
    submit.firstElementChild.textContent = next ? 'Entrar al panel' : 'Recibir código';
    el('feedback').textContent = code.value = '';
    (next ? code : email).focus();
  }
  back.addEventListener('click',()=>showStep(false));
  el('access').addEventListener('submit',async event=>{
    event.preventDefault();
    if (busy) return;
    busy = submit.disabled = back.disabled = true;
    el('feedback').textContent = '';
    try {
      const body = verifying ? {action:'verifyCode', code:code.value} : {action:'requestCode', email:email.value.trim()};
      const res = await fetch('/admin/api',{
        method:'POST', headers:{'Content-Type':'application/json','X-Studio-Admin':'1'},
        credentials:'same-origin', cache:'no-store', redirect:'error', body:JSON.stringify(body)
      });
      const result = await res.json();
      if (!res.ok || !result.ok) {
        el('feedback').textContent = result.error || 'No se ha podido completar el acceso.';
        if (verifying) code.select();
      } else if (verifying) {
        code.value = '';
        location.replace('/admin/');
      } else showStep(true);
    } catch {
      el('feedback').textContent = 'Comprueba tu conexión e inténtalo de nuevo.';
    } finally { busy = submit.disabled = back.disabled = false; }
  });
})();
