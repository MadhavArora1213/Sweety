import {createPool,migrate} from './db.js';
import {createApp} from './app.js';
const db=createPool();
await migrate(db);
const app=createApp({db,secret:process.env.JWT_SECRET,secureCookies:process.env.NODE_ENV==='production'&&process.env.COOKIE_SECURE!=='false',serveClient:true});
const port=Number(process.env.PORT??3001);
const server=app.listen(port,'0.0.0.0',()=>console.log('Sweety listening on port '+port));
async function stop(){server.close(async()=>{await db.end();process.exit(0);});}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
