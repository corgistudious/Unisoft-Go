const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
export async function onRequest({request,env,params}){const route=(params.path||[]).join("/");if(request.method!=="GET")return json({error:"Method not allowed"},405);
if(route==="health")return json({ok:true,service:"UniSoftGo",mode:"public-preview"});
if(route!=="news"&&route!=="events")return json({error:"Not found"},404);
if(!env.DB)return json({items:[],configured:false});
try{const result=await env.DB.prepare("SELECT id, title, summary, published_at FROM posts WHERE kind = ? AND published = 1 ORDER BY published_at DESC LIMIT 30").bind(route).all();return json({items:result.results||[]});}catch{return json({items:[],error:"Content unavailable"},503);}}
