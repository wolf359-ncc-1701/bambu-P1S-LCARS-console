// Local simulator network only. The proxy moves opaque frames to the
// Android fixture without having to know the key or decrypt a message.
import { createConnection } from 'node:net'
import { WebSocketServer } from 'ws'
const relay = new WebSocketServer({host:'127.0.0.1', port:18891, path:'/v1/control', maxPayload:8209})
relay.on('listening',()=>console.log('Simulator relay ready'))
relay.on('connection',(ws,req)=>{
  console.log('Opened WebSocket',Date.now(),req.url, 'auth',!!req.headers.authorization, 'origin',!!req.headers.origin)
  if (req.headers.origin || req.headers.authorization !== 'Bearer '+'a'.repeat(64)) { ws.close(1008); return }
  let id, socket, buffer=Buffer.alloc(0), phase=0
  const close=()=>{ socket?.destroy(); ws.terminate() }
  ws.on('error',close)
  ws.on('close',code=>{console.log('WebSocket closed in phase',phase,code,Date.now());socket?.destroy()})
  ws.on('message',(packet,binary)=>{
    console.log('Simulator client frame',phase,binary,packet.length)
    if (!binary) return close()
    if (phase===0 && packet[0]===1 && packet.length===17) {
      phase=1
      id=packet.subarray(1)
      socket=createConnection(8891,'127.0.0.1')
      socket.setTimeout(35000,close)
      socket.on('error',err=>{console.log('Java peer',err.code);close()})
      socket.on('data',data=>{
        buffer=Buffer.concat([buffer,data])
        if (phase===1 && buffer.length===16) {
          phase=2
          ws.send(Buffer.concat([Buffer.from([1]),id,buffer]))
          buffer=Buffer.alloc(0)
        } else if (phase===3 && buffer.length>=4 && buffer.length===buffer.readUInt32BE(0)+4) {
          phase=4
          ws.send(Buffer.concat([Buffer.from([2]),id,buffer.subarray(4)]))
        }
      })
    } else if (phase===2 && packet[0]===2 && packet.length>=45 && packet.subarray(1,17).equals(id)) {
      phase=3
      const len=Buffer.alloc(4)
      len.writeUInt32BE(packet.length-17)
      socket.write(Buffer.concat([len,packet.subarray(17)]))
    } else close()
  })
})
