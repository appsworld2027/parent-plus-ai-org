// Deterministic compiler of model-authored inputs/expectations. No inferred answers; independent controls judge behavior.
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),keys=(x,a)=>obj(x)&&Object.keys(x).sort().join(',')===[...a].sort().join(',');
const literal=x=>{
 if(typeof x==='string'){if(x.length>200)throw Error('oversized literal');return x;}
 if(x===null||typeof x==='boolean'||Number.isSafeInteger(x))return x;
 if(keys(x,['repeat'])&&keys(x.repeat,['character','count'])&&typeof x.repeat.character==='string'&&x.repeat.character.length===1&&Number.isSafeInteger(x.repeat.count)&&x.repeat.count>=1&&x.repeat.count<=200)return x.repeat.character.repeat(x.repeat.count);
 throw Error('unsupported literal');
};
function record(x){if(!keys(x,['id','title','version'])||typeof x.id!=='string'||!Number.isSafeInteger(x.version)||x.version<1)throw Error('expected complete record required');const title=literal(x.title);if(typeof title!=='string')throw Error('invalid expected title');return {id:x.id,title,version:x.version}}
function expected(x){if(keys(x,['ok','record'])&&x.ok===true)return {ok:true,record:record(x.record)};if(keys(x,['ok','code'])&&x.ok===false&&['invalid','stale','conflict'].includes(x.code))return {ok:false,code:x.code};throw Error('expected complete save outcome required')}
export function compileDevTestSpec(spec,name,{controllerBoundName=false}={}){
 if(!keys(spec,['name','steps'])||(controllerBoundName?typeof spec.name!=='string'||!spec.name.trim()||spec.name.length>100:spec.name!==name)||typeof name!=='string'||!/^[a-zA-Z0-9 -]{1,100}$/.test(name)||!Array.isArray(spec.steps)||spec.steps.length<2||spec.steps.length>12)throw Error('invalid typed test spec');
 const lines=["test('"+name+"', () => {","  const board = createBoard();"];
 for(const s of spec.steps){
  if(keys(s,['op','input','expect'])&&s.op==='save'&&keys(s.input,['tenant','id','title','expectedVersion','requestId'])){
   const input=Object.fromEntries(Object.entries(s.input).map(([k,v])=>[k,literal(v)]));
   lines.push('  assert.deepStrictEqual(board.save('+JSON.stringify(input)+'), '+JSON.stringify(expected(s.expect))+');');
  }else if(keys(s,['op','tenant','expect'])&&s.op==='list'){
   const tenant=literal(s.tenant);
   if(keys(s.expect,['throws'])&&s.expect.throws===true)lines.push('  assert.throws(() => board.list('+JSON.stringify(tenant)+'));');
   else if(Array.isArray(s.expect)&&s.expect.length<=12)lines.push('  assert.deepStrictEqual(board.list('+JSON.stringify(tenant)+'), '+JSON.stringify(s.expect.map(record))+');');
   else throw Error('expected list records or throws required');
  }else throw Error('unsupported test step');
 }
 return lines.join('\n')+'\n});';
}
