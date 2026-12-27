import {createPool,migrate} from './db.js';
const db=createPool();
try{await migrate(db);console.log('Schema ready.');}finally{await db.end();}
