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
