// Explicit scheduler with serializable jobs; no closure state in queued jobs.
// Domain rollback is implemented in application; not a general transaction engine.
export class Reference {
 constructor(app,state){this.app=app;this.x=state?structuredClone(state):{s:structuredClone(app.initial),q:[],outputs:[],at:0,mu:0,seq:0,status:'complete',dispatches:0};if(!state)app.start?.(this.context());}
 context(){const x=this.x;const enqueue=(at,mu,name,n)=>x.q.push({at,mu,seq:x.seq++,name,n});return {s:x.s,get status(){return x.status},set status(v){x.status=v},out:v=>x.outputs.push([x.at,v]),after:(d,name,n)=>enqueue(x.at+d,d===0?x.mu+1:0,name,n),emit:(name,n)=>enqueue(x.at,x.mu+1,name,n)};}
 stage(p){const x=this.x;if(x.status!=='faulted'){for(const a of p.inputs)x.q.push({at:a.at,mu:a.at===x.at?x.mu+1:0,seq:x.seq++,name:a.name,n:a.args[0]});while(x.q.length&&x.status!=='faulted'){x.q.sort((a,b)=>a.at-b.at||a.mu-b.mu||a.seq-b.seq);if(x.q[0].at>p.until)break;const j=x.q.shift();x.at=j.at;x.mu=j.mu;x.dispatches++;this.app.jobs[j.name](this.context(),j.n);}}return this.observe();}
 observe(){const x=this.x;return {memory:structuredClone(x.s),derived:this.app.derived?.(x.s)??{},outputs:structuredClone(x.outputs),status:x.status};}
 fork(){return new Reference(this.app,this.x);}
}
export function execute(app,plan){const r=new Reference(app);return plan.map(p=>r.stage(p));}
