export class Problem extends Error {
  constructor(status,message) { super(message); this.status=status; }
}
export function json(body,status=200,headers={}) {
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8',...headers}});
}
export function errorResponse(e) {
  return e instanceof Problem ? json({error:e.message},e.status) : json({error:'Layanan sementara tidak tersedia. Hubungi administrator.'},503);
}
