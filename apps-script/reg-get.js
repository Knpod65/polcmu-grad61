// เรียกเซิร์ฟเวอร์แบบมีเวลาจำกัด เงียบ 10 วินาทีจะถามซ้ำอีกครั้ง ใช้คำตอบที่มาก่อน เงียบเกิน 35 วินาทีถือว่าไม่ตอบ
function run(ok,bad){
  var end=0,live=0,name,args;
  var t=setTimeout(function(){finish(bad)(new Error('NO_ANSWER'))},35000),h=setTimeout(fire,10000);
  function finish(f){return function(x){if(!end){end=1;clearTimeout(t);clearTimeout(h);f(x)}}}
  function fire(){
    live++;var r=google.script.run.withSuccessHandler(finish(ok)).withFailureHandler(function(e){if(--live<1)finish(bad)(e)});
    r[name].apply(r,args);
  }
  function api(n){return function(){name=n;args=[].slice.call(arguments);fire()}}
  return {myStatus:api('myStatus'),myCode:api('myCode')};
}
function why(e){
  if(navigator.onLine===false)return 'ไม่มีอินเทอร์เน็ต ต่อเน็ตแล้วลองอีกครั้ง';
  return /BUSY|พร้อมกัน|มากเกินไป|simultaneous|too many/i.test(e.message)?'มีผู้ใช้งานพร้อมกันมาก รอสักครู่แล้วลองอีกครั้ง':'ระบบไม่ตอบ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง ข้อมูลที่ลงทะเบียนไว้ยังอยู่';
}
// ตรวจซ้ำเอง เพราะคำตอบอาจใช้เวลาครู่หนึ่งกว่าจะเข้าชีต
function get(q,tries){
  $('go').disabled=true;$('join').hidden=true;say('กำลังออกรหัส อย่าปิดหน้านี้');$('msg').className='msg busy';
  run(function(r){
    if(!r.found){
      if(r.blocked||r.shared){
        $('go').disabled=false;$('join').hidden=!r.blocked;
        return say(r.blocked?'ยังไม่ได้ OTP เพราะอีเมลที่ใช้ลงทะเบียนมีผู้ใช้แล้ว ให้ลงทะเบียนใหม่ด้วยอีเมลของคุณเอง':'อีเมลนี้มีผู้ลงทะเบียนมากกว่า 1 คน ใส่รหัสนักศึกษาของคุณแทน','bad');
      }
      if(tries>0)return setTimeout(function(){get(q,tries-1)},2500);
      $('go').disabled=false;$('join').hidden=false;return say('ไม่พบการลงทะเบียน ตรวจอีเมลหรือรหัสให้ตรงกับที่ใส่ในฟอร์มลงทะเบียน','bad');
    }
    try{localStorage.setItem('grad_me',r.otp)}catch(e){}
    cur=r.otp;$('how').textContent='แคปหน้าจอนี้เก็บไว้ได้เลย';
    $('qr').onload=function(){$('qr').onload=null;art.then(function(a){if(cur===r.otp)try{ticket(r.otp,a)}catch(e){}})}; // ทำรูปไม่ได้ก็ยังเห็น QR และ OTP
    $('qr').src='data:image/gif;base64,'+r.qr;$('qr').alt='QR เช็กอิน OTP '+r.otp;
    $('code').textContent=r.otp.slice(0,3)+' '+r.otp.slice(3);$('mine').textContent='QR ของ '+q;
    main.className='wide';$('ask').hidden=true;$('done').hidden=false;say('');window.scrollTo(0,0);
  },function(e){
    if(tries>0&&!/NO_ANSWER/.test(e.message)&&navigator.onLine!==false)return setTimeout(function(){get(q,tries-1)},1500+Math.random()*2500);
    $('go').disabled=false;say(why(e),'bad');
  }).myCode(q);
}
