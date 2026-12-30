import { cookieHeader, send } from "../../lib/server.js";
export default async function handler(req,res) {
  res.setHeader("Set-Cookie",cookieHeader("",0));
  return send(res,200,{success:true});
}
