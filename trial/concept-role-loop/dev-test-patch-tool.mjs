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

export function devTestSection(source,name){
 const marker="test('"+name+"',";
 const start=source.indexOf(marker),end=source.indexOf("\n\ntest(",start+marker.length);
 if(start<0||source.indexOf(marker,start+marker.length)>=0)throw Error('target test section missing or ambiguous');
 const section=source.slice(start,end<0?source.length:end);
 if(!section.trimEnd().endsWith('});'))throw Error('target test boundary invalid');
 return section;
}
export function applyDevSectionPatch(source,name,value){
 if(!value||Object.keys(value).join(',')!=='replacement'||typeof value.replacement!=='string')throw Error('exact single test replacement required');
 const old=devTestSection(source,name),next=value.replacement.trimEnd();
 if(!next.startsWith("test('"+name+"',")||!next.endsWith('});')||/\btest\.(?:skip|todo|only)\b/.test(next)||next.includes("\n\ntest("))throw Error('test replacement crosses target or skips coverage');
 return applyDevTestPatch(source,{edits:[{old,new:next}]});
}

export function devSaveSection(source){
 const marker='save(input) {',start=source.indexOf(marker),end=source.indexOf('\n  };',start+marker.length);
 if(start<0||end<0||source.indexOf(marker,start+marker.length)>=0)throw Error('save method missing or ambiguous');
 const old=source.slice(start,end);
 if(!old.trimEnd().endsWith('}'))throw Error('save method boundary invalid');
 return old;
}
export function applyDevSavePatch(source,value){
 if(!value||Object.keys(value).join(',')!=='replacement'||typeof value.replacement!=='string')throw Error('exact save method replacement required');
 const old=devSaveSection(source),next=value.replacement.trim();
 if(!next.startsWith('save(input) {')||!next.endsWith('}')||next.includes('\n  };'))throw Error('save replacement crosses method boundary');
 return applyDevTestPatch(source,{edits:[{old,new:next}]});
}

export function devCacheSections(source){
 const marker='const cacheKey = ',start=source.indexOf(marker),end=source.indexOf('\n\n      const record =',start);
 const store='tenantData.requestCache.set(cacheKey, result);';
 if(start<0||end<0||source.indexOf(marker,start+marker.length)>=0||source.split(store).length!==3)throw Error('exact cache source sections missing');
 return {lookup:source.slice(start,end),store};
}
export function applyDevCachePatch(source,value){
 if(!value||Object.keys(value).sort().join(',')!=='lookup,store'||typeof value.lookup!=='string'||typeof value.store!=='string'||!value.lookup.trim()||!value.store.trim()||value.lookup.length>1400||value.store.length>600)throw Error('invalid exact cache patch');
 const previous=devCacheSections(source);
 if(value.lookup===previous.lookup||value.store===previous.store||value.lookup.includes(previous.store)||value.store.includes(previous.lookup))throw Error('cache patch no-op or boundary escape');
 let code=source.replace(previous.lookup,()=>value.lookup.trim());
 if(code.split(previous.store).length!==3)throw Error('successful cache write count changed');
 code=code.split(previous.store).join(value.store.trim());
 if(code===source||Buffer.byteLength(code)>24000)throw Error('invalid cache patched code');
 return code;
}

/**
 * Compile only a model-selected, contract-safe policy for the existing cache spans.
 * No arbitrary generated JS; the chosen identity representation is preserved.
 * Reject unsafe choices rather than correcting the model's decisions silently.
 */
export function compileDevCachePlan(source,plan){
 if(!plan||Array.isArray(plan)||Object.keys(plan).sort().join(',')!=='identity,key,order,replay,store'||
    plan.key!=='requestId'||!['jsonTuple','fieldTuple'].includes(plan.identity)||plan.order!=='beforeVersion'||plan.replay!=='clone'||plan.store!=='successOnly')throw Error('unsafe or invalid typed cache plan');
 const fingerprint=plan.identity==='jsonTuple'?'JSON.stringify([id, trimmedTitle, expectedVersion])':'[id, trimmedTitle, expectedVersion]';
 const same=plan.identity==='jsonTuple'?'cached.fingerprint === fingerprint':'cached.fingerprint.length === fingerprint.length && cached.fingerprint.every((entry, index) => entry === fingerprint[index])';
 return applyDevCachePatch(source,{lookup:`const fingerprint = ${fingerprint};
      const cached = tenantData.requestCache.get(requestId);
      if (cached) {
        if (!(${same})) return { ok: false, code: 'conflict' };
        return cloneResult(cached.result);
      }`,store:'tenantData.requestCache.set(requestId, { fingerprint, result });'});
}
