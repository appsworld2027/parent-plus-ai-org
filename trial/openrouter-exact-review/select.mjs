// Offline catalogue screen only. Not provider-enforced no-charge eligibility or route authorization.
export const reviewerCandidates=Object.freeze(['google/gemma-4-31b-it:free','baidu/ernie-5.5-flash-preview:free','google/gemma-4-26b-a4b-it:free']);
const exactZero=v=>typeof v==='number'?Number.isFinite(v)&&v===0:typeof v==='string'&&/^0+(?:\.0+)?$/.test(v);
export function isFree(row){
 const pricing=row?.pricing;
 return !!(typeof row?.id==='string'&&row.id.endsWith(':free')&&pricing&&typeof pricing==='object'&&!Array.isArray(pricing)&&
 Object.hasOwn(pricing,'prompt')&&Object.hasOwn(pricing,'completion')&&
 Object.values(pricing).every(exactZero)&&
 Array.isArray(row.supported_parameters)&&row.supported_parameters.includes('response_format'));
}
export function selectReviewer(rows,requested){
 if(!reviewerCandidates.includes(requested)||!Array.isArray(rows))return null;
 return rows.some(row=>row?.id===requested&&isFree(row))?requested:null;
}
