import fs from 'node:fs';
export const originalNames=['resource','resource-budget','service','preservation','nested'];
export function fixture(n){return ['spec','request'].map(k=>JSON.parse(fs.readFileSync(new URL(`../synthesis/examples/${n}.${k}.json`,import.meta.url))));}
export function scaled(n=32,late=false){const [s,q]=fixture('nested');s.axes[0].choices=Array.from({length:n},(_,i)=>({label:`v${i}`,inputs:i?[{kind:'inject',name:'set',args:[late&&i<n-1?0:i],at:1}]:[]}));s.maxScenarios=n;return [s,q];}
export function cases(){return [...originalNames.map(n=>[n,...fixture(n)]),['scaled-32',...scaled()],['late-32',...scaled(32,true)]];}
