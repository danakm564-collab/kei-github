// Run with gpt-tokenizer@4.1.2 installed outside the project via NODE_PATH.
// Argument: path to the unpacked alpha.4 skills/kei-github directory.
const {encode}=require('gpt-tokenizer/encoding/o200k_base');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const size=(dir,refs)=>['SKILL.md',...refs.map(x=>'references/'+x+'.md')]
  .reduce((n,path)=>n+encode(readFileSync(join(dir,path),'utf8')).length,0);
const cases=[
 ['status',[],[]],['setup',[],['setup']],['PR review',[],['review']],
 ['coded task through push',['coordination'],['tasks','review']],
 ['cross-repo coded push',['coordination'],['tasks','review','coordination']]
];
let a=0,b=0;
for(const [name,oldRefs,newRefs] of cases){
 const old=size(process.argv[2],oldRefs),next=size(join(__dirname,'../skills/kei-github'),newRefs);
 console.log(name,old,next,((1-next/old)*100).toFixed(1)+'%');
 a+=old;b+=next;
}
console.log('Combined (one of each)',a,b,((1-b/a)*100).toFixed(1)+'%');
