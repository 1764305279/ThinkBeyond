import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {renderScore} from './score.mjs'

const {tracks,rate} = renderScore()
const dir = resolve(import.meta.dirname,'../../outputs/shrine/music')
mkdirSync(dir,{recursive:true})
for (const [k,[l,r]] of tracks.entries()) {
  const data = Buffer.alloc(44+l.length*4)
  data.write('RIFF')
  data.writeUInt32LE(data.length-8,4)
  data.write('WAVEfmt ',8)
  data.writeUInt32LE(16,16)
  data.writeUInt16LE(1,20)
  data.writeUInt16LE(2,22)
  data.writeUInt32LE(rate,24)
  data.writeUInt32LE(rate*4,28)
  data.writeUInt16LE(4,32)
  data.writeUInt16LE(16,34)
  data.write('data',36)
  data.writeUInt32LE(data.length-44,40)
  for (let i=0; i<l.length; i++) {
    data.writeInt16LE(Math.round(l[i]*32767),44+i*4)
    data.writeInt16LE(Math.round(r[i]*32767),46+i*4)
  }
  const file = '云上花信.'+(k ? 'night' : 'day')+'.wav'
  writeFileSync(resolve(dir,file),data)
  console.log(file, l.length/rate, 's')
}
