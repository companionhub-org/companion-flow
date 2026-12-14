import http from 'node:http';
import {readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url),allowed=new Set(['studio/index.html','studio/app.js','studio/style.css','dist/session.js','dist/kernel.js','dist/parser.js']);
const port=Number(process.argv[2]??8765);
http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,key=p==='/'?'studio/index.html':p.startsWith('/dist/')?p.slice(1):'studio/'+p.slice(1);if(req.method!=='GET'||!allowed.has(key)){res.writeHead(404);res.end();return;}const body=await readFile(new URL(key,root));res.writeHead(200,{'Content-Type':key.endsWith('.js')?'text/javascript; charset=utf-8':key.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body);}catch{res.writeHead(500);res.end();}}).listen(port,'127.0.0.1',()=>console.log(`Flow Studio: http://127.0.0.1:${port}`));
