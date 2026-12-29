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
