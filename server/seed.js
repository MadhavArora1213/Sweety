import bcrypt from 'bcryptjs';
import {createPool,migrate} from './db.js';
import {today} from './validation.js';
const db=createPool();
try{
  await migrate(db);
  const hash=await bcrypt.hash('DemoSweety!2026',12);
  const {rows:[user]}=await db.query(`INSERT INTO users(name,email,password_hash) VALUES('Demo Patient','demo@sweety.example',$1) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash RETURNING id`,[hash]);
  const current=today();
  for(let i=0;i<45;i++){
    const d=new Date(current+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-i);
    if(i%9===5)continue;
    const date=d.toISOString().slice(0,10);
    const values=[['fasting',100+(i*7)%25],['after_breakfast',128+(i*11)%30],['after_lunch',137+(i*9)%35],['after_dinner',120+(i*13)%28]];
    for(const [slot,value] of values.slice(0,i===0?3:i%11===0?2:4))
      await db.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',[user.id,date,slot,value]);
  }
  console.log('Fictional demo account: demo@sweety.example / DemoSweety!2026');
}finally{await db.end();}
