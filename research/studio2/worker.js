// Trusted local JSON / Flow only. No eval of user input. Worker termination
// cancels the whole current operation; never exports a partially run search.
self.onmessage=({data:m})=>{
 try{
  const {op,spec,request,index,doc}=m;let result,encoded=null,verification=null;
  if(op==='explore'){result=exploration.exploreShared(spec);encoded=exploration.encode(spec,result);}
  else if(op==='scenario'){result=exploration.reproduceScenario(spec,index);}
  else if(op==='minimize'){result=minimization.minimize(spec,request);encoded=minimization.encode(spec,request,result);}
  else if(op==='repair'){result=repairing.repair(spec,request);encoded=repairing.encode(spec,request,result);}
  else if(op==='verify'){
   if(doc.version===minimization.VERSION)verification=minimization.verifyDocument(doc,spec,request);
   else if(doc.version===repairing.VERSION)verification=repairing.verifyDocument(doc,spec,request);
   else verification=exploration.verifyDocument(doc,spec);
   result=doc.result;encoded=JSON.stringify(doc);
  }else throw Error('E_STUDIO_OPERATION');
  self.postMessage({ok:true,result,encoded,verification});
 }catch(e){self.postMessage({ok:false,message:String(e?.message??e)});}
};
