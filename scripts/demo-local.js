// Standalone local demo with an actual temporary PostgreSQL server; no Docker needed.
import EmbeddedPostgres from 'embedded-postgres';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createPool,migrate} from '../server/db.js';
import {createApp} from '../server/app.js';
const dir=await mkdtemp(join(tmpdir(),'sweety-demo-'));
const dbPort=Number(process.env.LOCAL_DB_PORT??55434), port=Number(process.env.PORT??3001);
const password=randomBytes(18).toString('hex');
const database=new EmbeddedPostgres({databaseDir:join(dir,'postgres'),user:'postgres',password,port:dbPort,persistent:false,postgresFlags:['-c','unix_socket_directories='],initdbFlags:['--locale=C','--encoding=UTF8'],onLog:()=>{},onError:console.error});
let pool,server,started=false,closing=false;
async function stop(){
  if(closing)return;closing=true;
  if(server)await new Promise(resolve=>server.close(resolve));
  if(pool)await pool.end();
  if(started)await database.stop();
  await rm(dir,{recursive:true,force:true});
}
process.on('SIGINT',()=>stop().then(()=>process.exit()));
process.on('SIGTERM',()=>stop().then(()=>process.exit()));
try{
  await database.initialise();await database.start();started=true;
  const databaseUrl='postgresql://postgres:'+password+'@127.0.0.1:'+dbPort+'/postgres';
  pool=createPool(databaseUrl);await migrate(pool);
  await new Promise((resolve,reject)=>{
    const seed=spawn(process.execPath,['server/seed.js'],{env:{...process.env,DATABASE_URL:databaseUrl},stdio:'inherit'});
    seed.on('exit',code=>code===0?resolve():reject(new Error('Seed failed')));
  });
  const app=createApp({db:pool,secret:randomBytes(32).toString('hex'),serveClient:true});
  server=app.listen(port,'127.0.0.1',()=>console.log('Demo ready at http://localhost:'+port));
}catch(e){console.error(e);await stop();process.exitCode=1;}
