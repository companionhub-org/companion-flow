// Structural reduction only: equal ordered stage plans in one fixed experiment.
// No state equivalence, no changed enumeration, no pruned scenarios.
export const CACHE_ENTRIES=8;
export const KEY_CHAR_BUDGET=2_000_000;

// Index only proper prefixes of the *visited* combinations. Bounded metadata;
// on overflow the optimized evaluator falls back to its original algorithm.
export function indexPrefixes(count,select){
 const root={children:new Map()}; const paths=[];let keyChars=0;
 for(let i=0;i<count;i++){
  const suffix=select(i).suffix;let node=root;const path=[];
  for(let j=0;j<suffix.length-1;j++){
   // The validated JSON input is already closed. Retain key order as well
   // as values to preserve the compact evidence bytes of the reference run.
   const key=JSON.stringify(suffix[j]);let child=node.children.get(key);
   if(!child){keyChars+=key.length;if(keyChars>KEY_CHAR_BUDGET)return null;
    child={children:new Map(),uses:0};node.children.set(key,child);}
   child.uses++;path.push(child);node=child;
  }
  paths.push(path);
 }
 return paths.some(path=>path.some(n=>n.uses>1))?paths:null;
}

/** A cache belongs to exactly one program, config, root session and search.
 * Only closed, successful prefixes can be retained. A failed probe is never
 * used to seed a continuation; the reference path constructs the full plan.
 * LRU bounds live cached contexts; a miss affects work, never semantics.
 */
export class PrefixCache {
 #cache=new Map(); #failed=new Set();
 constructor(paths){this.paths=paths;}
 continue(index,root,suffix,extend,finish){
  if(!this.paths||root.session.position().status!=='complete')return finish(root,suffix);
  const path=this.paths[index];let current=root,depth=0;
  // Deepest exact match. Node identity encodes every stage since the root.
  for(let j=path.length-1;j>=0;j--){
   const hit=this.#cache.get(path[j]);if(hit){current=hit;depth=j+1;
    this.#cache.delete(path[j]);this.#cache.set(path[j],hit);break;}
  }
  // Jump across any unshared stages to the next useful closed prefix.
  for(let j=depth;j<path.length;j++){
   const node=path[j];
   if(node.uses<2)break; // a child can never have more users than its parent
   if(this.#failed.has(node))break;
   const next=extend(current,suffix.slice(depth,j+1));
   if(next.session.position().status!=='complete'){
    this.#failed.add(node);break; // do not export a truncated plan or fork a fault
   }
   current=next;depth=j+1;this.#cache.set(node,next);
   if(this.#cache.size>CACHE_ENTRIES)this.#cache.delete(this.#cache.keys().next().value);
  }
  return finish(current,suffix.slice(depth));
 }
}
