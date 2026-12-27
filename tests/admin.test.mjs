import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packedWorker } from '../tools/pack-admin.mjs';
import { fixtureDB } from './db.mjs';

const source = packedWorker();
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const origin = 'https://studioai3d.com';
const owner = 'owner@example.net';
const draft = {subject:'La nueva versión',body:'Hola\n<video> & gracias',audience:'newsletter',locale:''};

function setup(t) {
  const {db,binding} = fixtureDB(t);
  const env = {WAITLIST:binding, RESEND_API_KEY:'mock'};
  const sent = [];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    sent.push(JSON.parse(options.body));
    return Response.json({id:crypto.randomUUID()});
  });
  const call = (path,options={},base=origin) => worker.fetch(new Request(base+path,options),env);
  const post = (values,cookie='',headers={},path='/admin/api')=>call(path,{
    method:'POST',headers:{Origin:origin, 'Content-Type':'application/json','X-Studio-Admin':'1',
    'CF-Connecting-IP':'192.0.2.1', Cookie:cookie,...headers},body:JSON.stringify(values)
  });
  const request = async (email=owner) => {
    const result = await post({action:'requestCode',email});
    assert.equal(result.status,200);
    const challenge = result.headers.get('Set-Cookie')?.split(';')[0];
    const code = sent.at(-1)?.text?.match(/\b\d{8}\b/)?.[0];
    return {challenge,code};
  };
  const verify = (challenge,code)=>post({action:'verifyCode',code},challenge);
  const login = async ()=>{
    const {challenge,code} = await request();
    assert.ok(code);
    const res = await verify(challenge,code);
    assert.equal(res.status,200);
    const set = res.headers.getSetCookie().find(s=>s.startsWith('__Host-studio-session='));
    for (const flag of ['Path=/','Max-Age=28800','Secure','HttpOnly','SameSite=Strict']) assert.ok(set.includes(flag));
    return set.split(';')[0];
  };
  const add = async (n,newsletter=true,locale='es')=>{
    const key = crypto.randomUUID();
    const res = await post({action:'join',key,website:'',email:'persona'+n+'@example.com',locale,newsletter},
      '',{'CF-Connecting-IP':'198.51.100.'+(n+1)},'/api/waitlist');
    assert.equal(res.status,200);
    return key;
  };
  db.exec('CREATE TABLE admin_owner(id INTEGER PRIMARY KEY CHECK(id=1),email TEXT NOT NULL UNIQUE)');
  db.prepare('INSERT INTO admin_owner VALUES(1,?)').run(owner);
  return {call,post,verify,request,login,db,add,sent,env};
}

test('la página pública y las rutas sin sesión no exponen el panel, contactos ni claves',async t=>{
  const {call,post,sent} = setup(t);
  const home = await call('/admin/');
  const page = await home.text();
  assert.match(page,/login\.js/);
  assert.ok(!page.includes(owner) && !page.includes('panel.js'));
  assert.match(home.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  for (const path of ['panel.css','panel.js','api','mail.js','router.js','panel.html','login.html','?x=1']) {
    const res = await call('/admin/'+path);
    assert.ok(res.status>=400);
    assert.match(res.headers.get('Cache-Control'),/no-store/);
  }
  for (const action of ['list','stats','mailTest','mailPrepare','mailSend','mailHistory','logout']) {
    assert.equal((await post({action,...draft})).status,401);
  }
  assert.equal((await call('/admin/',{},'https://studioai3d.pages.dev')).status,404);
  assert.equal((await post({action:'requestCode',email:owner},'',{Origin:'https://example.net'})).status,403);
  assert.equal((await post({action:'requestCode',email:owner},'',{'X-Studio-Admin':''})).status,403);
  assert.equal((await post({data:'x'.repeat(33000)})).status,413);
  assert.equal(sent.length,0);
});

test('solo se envía al propietario, el código queda ligado al navegador y se consume una vez',async t=>{
  const {post,request,verify,call,sent,db} = setup(t);
  const other = await request('otra@example.com');
  assert.equal(sent.length,0);
  const {challenge,code} = await request(owner.toUpperCase());
  assert.deepEqual(sent[0].to,[owner]);
  assert.equal((await verify(other.challenge,code)).status,401);
  assert.equal((await verify('',code)).status,401);
  const res = await verify(challenge,code);
  assert.equal(res.status,200);
  assert.equal((await verify(challenge,code)).status,401);
  const cookie = res.headers.getSetCookie()[1].split(';')[0];
  assert.ok(!cookie.includes(db.prepare('SELECT token FROM admin_sessions').get().token));
  assert.match(await (await call('/admin/',{headers:{Cookie:cookie}})).text(),/panel\.js/);
  assert.equal((await post({action:'logout'},cookie)).status,200);
  assert.equal((await post({action:'mailHistory'},cookie)).status,401);
});

test('caducidad y límites de intentos y solicitudes',async t=>{
  const {request,verify,db,sent,post} = setup(t);
  const {challenge,code} = await request();
  await request();
  assert.equal(sent.length,1);
  const wrong = code==='00000000'?'11111111':'00000000';
  for(let n=0;n<5;n++)assert.equal((await verify(challenge,wrong)).status,401);
  assert.equal((await verify(challenge,code)).status,401);
  db.exec('UPDATE admin_codes SET created=created-700000, tries=0');
  assert.equal((await verify(challenge,code)).status,401);
  for(let n=0;n<8;n++)await request('other@example.com');
  assert.equal((await post({action:'requestCode',email:owner})).status,429);
});

test('la sesión caduca y se revoca al cambiar de propietario',async t=>{
  const {login,db,post} = setup(t);
  const cookie = await login();
  db.exec('UPDATE admin_sessions SET expires=0');
  assert.equal((await post({action:'mailHistory'},cookie)).status,401);
  db.prepare('UPDATE admin_sessions SET expires=?').run(Date.now()+10000);
  db.exec("UPDATE admin_owner SET email='other@example.com'");
  assert.equal((await post({action:'mailHistory'},cookie)).status,401);
});

test('actividad, idioma, paginación, búsqueda y preferencias actuales sin identificadores privados',async t=>{
  const {post,login,add} = setup(t);
  const cookie = await login();
  for(let i=0;i<23;i++)await add(i,i%2===0,i===0?'de':'es');
  const read = async values =>(await post(values,cookie)).json();
  const stats = await read({action:'stats',days:30});
  assert.equal(stats.total,23);assert.equal(stats.newsletter,12);assert.equal(stats.betaOnly,11);
  assert.equal(stats.series.length,30);assert.equal(stats.series.reduce((a,b)=>a+b.total,0),23);
  assert.equal(stats.accepted,23);assert.equal(stats.locales.length,2);
  assert.equal((await read({action:'list',page:2})).rows.length,3);
  assert.equal((await read({action:'list',audience:'betaOnly'})).total,11);
  assert.equal((await read({action:'list',search:'%'})).total,0);
  const list = await read({action:'list',audience:'newsletter',locale:'de',search:'PERSONA'});
  assert.equal(list.total,1);
  assert.equal(list.rows[0].email,'persona0@example.com');
  assert.doesNotMatch(JSON.stringify(list),/hash|unsubscribe|token/);
  assert.equal((await post({action:'list',page:0},cookie)).status,400);
});

test('las pruebas solo llegan al dueño y las campañas verifican audiencia, bajas, confirmación y duplicados',async t=>{
  const {post,login,add,sent} = setup(t);
  const cookie = await login();
  const send = async (action,values={})=>(await post({action,...values},cookie)).json();
  const key = await add(1);
  await add(2,false);
  await add(3,true,'fr');
  const n = sent.length;
  assert.ok((await send('mailTest',{...draft,to:'other@example.com'})).ok);
  assert.deepEqual(sent.at(-1).to,[owner]);
  assert.ok(!sent.at(-1).html.includes('<video>'));
  assert.equal((await send('mailPrepare',{...draft,link:'javascript:alert(1)',label:'ir'})).ok,false);
  const prepared = await send('mailPrepare',draft);
  assert.equal(prepared.total,2);
  await post({action:'leave',key},'',{},'/api/waitlist');
  const {id,total} = prepared;
  assert.equal((await send('mailSend',{id,total:3})).ok,false);
  assert.equal(sent.length,n+1);
  const first = await send('mailSend',{id,total});
  assert.equal(first.status,'done');assert.equal(first.skipped,1);assert.equal(first.sent,1);
  assert.deepEqual(sent.at(-1).to,['persona3@example.com']);
  assert.match(sent.at(-1).text,/#unsubscribe=[0-9a-f]{64}/);
  await send('mailSend',{id,total});
  assert.equal(sent.length,n+2);
  assert.equal((await send('mailHistory')).rows.length,1);
  assert.equal((await send('mailPrepare',{...draft,audience:'launch'})).total,2);
});
