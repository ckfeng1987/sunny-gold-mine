// Render the original pixel scene to a PNG using only Node.js built-ins.
// The scene renderer currently uses opaque fillRect and drawImage operations.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

class PixelCanvas {
  constructor(width=0,height=0) { this._width=width; this._height=height; this.allocate(); }
  allocate() { this.pixels=new Uint8Array(this._width*this._height*4); }
  set width(value) { this._width=value; this.allocate(); }
  get width() { return this._width; }
  set height(value) { this._height=value; this.allocate(); }
  get height() { return this._height; }
  getContext() { return this.context || (this.context=new PixelContext(this)); }
}

const colors=new Map();
function parseColor(hex) {
  if (!colors.has(hex)) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error("Unsupported color " + hex);
    colors.set(hex,[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16),255]);
  }
  return colors.get(hex);
}

class PixelContext {
  constructor(canvas) { this.canvas=canvas; this.fillStyle="#000000"; }
  fillRect(x,y,width,height) {
    const c=this.canvas, color=parseColor(this.fillStyle);
    for (let row=Math.max(0,y); row<Math.min(c.height,y+height); row++) {
      for (let col=Math.max(0,x); col<Math.min(c.width,x+width); col++) c.pixels.set(color,(row*c.width+col)*4);
    }
  }
  drawImage(source,x,y) {
    const c=this.canvas;
    for (let row=0; row<source.height; row++) {
      const destY=row+y;
      if (destY<0 || destY>=c.height) continue;
      for (let col=0; col<source.width; col++) {
        const destX=col+x, src=(row*source.width+col)*4;
        if (destX>=0 && destX<c.width && source.pixels[src+3]) {
          c.pixels.set(source.pixels.subarray(src,src+4),(destY*c.width+destX)*4);
        }
      }
    }
  }
}

function crc32(buffer) {
  let crc=-1;
  for (const byte of buffer) {
    crc^=byte;
    for (let i=0; i<8; i++) crc=(crc>>>1)^((crc&1) ? 0xedb88320 : 0);
  }
  return (crc^-1)>>>0;
}
function chunk(name,data) {
  const type=Buffer.from(name), length=Buffer.alloc(4), crc=Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(Buffer.concat([type,data])));
  return Buffer.concat([length,type,data,crc]);
}
function encodePng(canvas,scale) {
  const width=canvas.width*scale, height=canvas.height*scale;
  const raw=Buffer.alloc((width*4+1)*height);
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const src=(Math.floor(y/scale)*canvas.width+Math.floor(x/scale))*4;
    raw.set(canvas.pixels.subarray(src,src+4),y*(width*4+1)+1+x*4);
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width,0); header.writeUInt32BE(height,4); header[8]=8; header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",zlib.deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
}

global.document={createElement(name) {
  if (name!=="canvas") throw new Error("Unsupported element " + name);
  return new PixelCanvas();
}};
global.GoldEngine=require("../engine.js");
require("../art.js");
const canvas=new PixelCanvas(512,288);
global.GoldArt.createRenderer(canvas).draw(new GoldEngine.Game(),0,0,true);
const output=process.argv[2] || path.join(__dirname,"..","scene-preview.png");
fs.writeFileSync(output,encodePng(canvas,2));
console.log("场景预览已保存到 " + output);
