/** Exact product public Magpie API-key envelope, no other route/secret.
 * Only this independently owned loopback test listener is in scope. */
export function verifyMagpieLocalRequest(req,url,port){
 return port===3425&&req?.method==='POST'&&req.socket?.remoteAddress==='127.0.0.1'&&req.socket?.localAddress==='127.0.0.1'&&req.headers?.host==='127.0.0.1:3425'&&
  url?.origin==='http://127.0.0.1'&&!url.username&&!url.password&&!url.hash&&['/v1/messages','/v1/messages/count_tokens'].includes(url.pathname)&&['','?beta=true'].includes(url.search)&&
  (req.headers['content-encoding']===undefined||req.headers['content-encoding']==='identity')&&req.headers['x-api-key']==='magpie-claude'&&req.headers.authorization===undefined;
}
