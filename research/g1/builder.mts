import type {Expr, Program, Stmt, Value} from '../../dist/index.js';
export const lit=(lit:Value):Expr=>({lit});
export const ref=(ref:string):Expr=>({ref});
export const op=(op:Extract<Expr,{op:unknown}>['op'],left:Expr,right:Expr):Expr=>({op,left,right});
export const set=(set:string,value:Expr):Stmt=>({set,value});
export const print=(print:Expr):Stmt=>({print});
export const emit=(emit:string,...args:Expr[]):Stmt=>({emit,args});
export const after=(after:number,...body:Stmt[]):Stmt=>({after,body});
export const every=(after:number,...body:Stmt[]):Stmt=>({after,repeat:true,body});
export const request=(request:string,payload:Expr,reply:string):Stmt=>({request,payload,reply});
export class Model {
  private p:Program={signals:Object.create(null),derives:[],events:Object.create(null),handlers:[],bootstrap:[]};
  private names=new Set<string>();
  private declare(name:string){
    if(this.names.has(name))throw new Error(`Duplicate declaration: ${name}`);
    this.names.add(name);
  }
  signal(name:string,value:Value){this.declare(name);this.p.signals[name]=value;return this;}
  derive(name:string,expr:Expr){this.declare(name);this.p.derives.push({name,expr});return this;}
  event(name:string,...params:string[]){this.declare(name);this.p.events[name]=params;return this;}
  on(event:string,...body:Stmt[]){this.p.handlers.push({event,body});return this;}
  start(...body:Stmt[]){this.p.bootstrap!.push(...body);return this;}
  build():Program{return structuredClone(this.p);}
}
