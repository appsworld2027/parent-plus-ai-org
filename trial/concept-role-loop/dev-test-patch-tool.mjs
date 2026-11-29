// Bounded exact-source replacement. Never execute candidate source outside the locked sandbox.
export function applyDevTestPatch(original,patch){
 if(typeof original!=='string'||!original.trim()||!patch||Array.isArray(patch)||Object.keys(patch).join(',')!=='edits'||!Array.isArray(patch.edits)||patch.edits.length<1||patch.edits.length>6)throw Error('invalid test patch');
 let next=original;
 for(const e of patch.edits){
  if(!e||Object.keys(e).sort().join(',')!=='new,old'||typeof e.old!=='string'||typeof e.new!=='string'||!e.old.trim()||!e.new.trim()||e.old.length>1800||e.new.length>2400||e.old===e.new||e.new.includes('\u0000'))throw Error('invalid bounded edit');
  const index=next.indexOf(e.old);
  if(index<0||next.indexOf(e.old,index+e.old.length)>=0)throw Error('source edit not unique');
  next=next.slice(0,index)+e.new+next.slice(index+e.old.length);
 }
 if(Buffer.byteLength(next)>24000||next===original)throw Error('invalid patched test source');
 return next;
}
