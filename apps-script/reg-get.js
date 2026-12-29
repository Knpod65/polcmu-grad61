// เรียกเซิร์ฟเวอร์แบบมีเวลาจำกัด ถ้าเงียบเกินกำหนดให้ถือว่าไม่ตอบ หน้าเว็บจะได้ไม่ค้าง
function run(ok,bad){
  var end=0,t=setTimeout(function(){if(!end){end=1;bad(new Error('NO_ANSWER'))}},35000);
  function once(f){return function(x){if(!end){end=1;clearTimeout(t);f(x)}}}
  return google.script.run.withSuccessHandler(once(ok)).withFailureHandler(once(bad));
}
function why(e){
  if(navigator.onLine===false)return 'ไม่มีอินเทอร์เน็ต ต่อเน็ตแล้วลองอีกครั้ง';
  return /BUSY/.test(e.message)?'มีผู้ใช้งานพร้อมกันมาก รอสักครู่แล้วลองอีกครั้ง':'ระบบไม่ตอบ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง ข้อมูลที่ลงทะเบียนไว้ยังอยู่';
}
// ตรวจซ้ำเอง เพราะคำตอบอาจใช้เวลาครู่หนึ่งกว่าจะเข้าชีต
function get(q,tries){
  $('go').disabled=true;$('join').hidden=true;say('กำลังออกรหัส อย่าปิดหน้านี้');$('msg').className='msg busy';
  run(function(r){
    if(!r.found){
      if(tries>0)return setTimeout(function(){get(q,tries-1)},2500);
      $('go').disabled=false;$('join').hidden=false;return say('ไม่พบอีเมลนี้ ตรวจตัวสะกดให้ตรงกับที่พิมพ์ในฟอร์มลงทะเบียน','bad');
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
