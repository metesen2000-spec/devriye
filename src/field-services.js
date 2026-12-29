import {decodeNdefTextRecord,isNdefSupported} from "./field-rules.js";

export function getPosition(options={}){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(new Error("Bu cihaz konum hizmeti sunmuyor."));
  navigator.geolocation.getCurrentPosition(
   resolve,
   error=>{
    const messages={
     1:"Konum izni reddedildi. Tarayıcı ayarlarından konum izni verip yeniden deneyin.",
     2:"Konum alınamadı. GPS sinyalini kontrol edip açık alanda yeniden deneyin.",
     3:"Konum isteği zaman aşımına uğradı. Yeniden deneyin."
    };
    reject(new Error(messages[error.code]||"Konum bilgisi alınamadı."));
   },
   {enableHighAccuracy:true,timeout:options.timeout||12000,maximumAge:0}
  );
 });
}
function readFile(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));
  reader.onerror=()=>reject(new Error("Fotoğraf dosyası okunamadı."));
  reader.readAsDataURL(file);
 });
}
function loadImage(url){
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error("Fotoğraf görüntüsü açılamadı."));
  image.src=url;
 });
}
function canvasBlob(canvas){
 return new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Fotoğraf damgası oluşturulamadı.")),"image/jpeg",0.84);
 });
}
function blobDataUrl(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));
  reader.onerror=()=>reject(new Error("Damgalı fotoğraf okunamadı."));
  reader.readAsDataURL(blob);
 });
}
export async function createStampedPhoto(file){
 if(!file||!String(file.type||"").startsWith("image/"))throw new Error("Lütfen geçerli bir fotoğraf seçin.");
 const position=await getPosition();
 const source=await readFile(file);
 const image=await loadImage(source);
 const scale=Math.min(1,1600/Math.max(image.width,image.height));
 const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale));
 const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Fotoğraf damgalama alanı açılamadı.");
 ctx.drawImage(image,0,0,width,height);
 const capturedAt=new Date().toISOString();
 const latitude=position.coords.latitude,longitude=position.coords.longitude,accuracy=position.coords.accuracy;
 let grid="MGRS hesaplanamadı";
 try{if(globalThis.mgrs?.forward)grid=globalThis.mgrs.forward([longitude,latitude],4);}catch{}
 const lines=[
  "Tarih/Saat: "+new Date(capturedAt).toLocaleString("tr-TR"),
  "Koordinat: "+latitude.toFixed(6)+", "+longitude.toFixed(6),
  "MGRS: "+grid,
  "GPS hata payı: ±"+Math.round(accuracy)+" m"
 ];
 const padding=Math.max(10,Math.round(width*0.018)),fontSize=Math.max(12,Math.round(width*0.021)),lineHeight=Math.round(fontSize*1.5);
 const panelHeight=padding*2+lineHeight*lines.length,top=Math.max(0,height-panelHeight);
 ctx.fillStyle="rgba(0,0,0,.76)";ctx.fillRect(0,top,width,panelHeight);
 ctx.font="600 "+fontSize+"px system-ui, sans-serif";ctx.textBaseline="top";ctx.fillStyle="#ffffff";
 lines.forEach((line,index)=>ctx.fillText(line,padding,top+padding+index*lineHeight,width-padding*2));
 const blob=await canvasBlob(canvas);
 return {dataUrl:await blobDataUrl(blob),capturedAt,location:{latitude,longitude,accuracy},mgrs:grid,mimeType:"image/jpeg",width,height,bytes:blob.size};
}
export function makeQrSvg(value){
 if(typeof globalThis.qrcode!=="function")throw new Error("QR üretim kütüphanesi yüklenemedi.");
 const qr=globalThis.qrcode(0,"M");qr.addData(String(value));qr.make();
 return qr.createSvgTag(4,2);
}
export function makeQrDeepLink(token){
 const url=new URL("./",window.location.href);
 url.search="";url.hash="";url.searchParams.set("verify",token);
 return url.toString();
}
export function stopQrCamera(video,stream,frameRef){
 if(frameRef?.id)cancelAnimationFrame(frameRef.id);
 if(stream)stream.getTracks().forEach(track=>track.stop());
 if(video){video.pause();video.srcObject=null;}
}
export async function scanQrCamera(video,onDecoded){
 if(!("BarcodeDetector" in window))return {unsupported:true,message:"Bu tarayıcı yerleşik QR okuyucu sunmuyor. iPhone'da Kamera uygulamasından QR kodu okutun; açılan bağlantı Devriye'ye döner. Alternatif olarak kodu elle girin."};
 if(!navigator.mediaDevices?.getUserMedia)return {unsupported:true,message:"Kamera erişimi kullanılamıyor. Cihaz kamerası veya elle kod girişi ile devam edin."};
 const Detector=window.BarcodeDetector;
 const detector=new Detector({formats:["qr_code"]});
 const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"}}});
 video.srcObject=stream;
 try{await video.play();}catch(error){stopQrCamera(video,stream);throw new Error("Kamera başlatılamadı: "+error.message);}
 const frameRef={id:0,stopped:false};
 const loop=async()=>{
  if(frameRef.stopped)return;
  try{
   const codes=await detector.detect(video);
   if(codes.length&&codes[0].rawValue){
    frameRef.stopped=true;stopQrCamera(video,stream,frameRef);onDecoded(codes[0].rawValue);return;
   }
  }catch{}
  frameRef.id=requestAnimationFrame(loop);
 };
 frameRef.id=requestAnimationFrame(loop);
 return {unsupported:false,stream,frameRef,stop:()=>{frameRef.stopped=true;stopQrCamera(video,stream,frameRef);}};
}
export async function writeNfcToken(token){
 if(!isNdefSupported())throw new Error("Bu cihaz/tarayıcı Web NFC desteklemiyor. QR veya elle kod kullanın.");
 const reader=new window.NDEFReader();
 await reader.write({records:[{recordType:"text",data:"DEVRIYE:"+token}]});
 return true;
}
export async function readNfcToken(timeoutMs=30000){
 if(!isNdefSupported())throw new Error("Bu cihaz/tarayıcı Web NFC desteklemiyor. QR veya elle kod kullanın.");
 const reader=new window.NDEFReader(),controller=new AbortController();
 return new Promise(async(resolve,reject)=>{
  let settled=false;
  const finish=(error,value)=>{
   if(settled)return;settled=true;clearTimeout(timer);controller.abort();
   reader.removeEventListener("reading",onReading);
   reader.removeEventListener("readingerror",onError);
   if(error)reject(error);else resolve(value);
  };
  const onReading=event=>{
   for(const record of event.message.records||[]){
    const token=decodeNdefTextRecord(record);
    if(token){finish(null,token);return;}
   }
   finish(new Error("NFC kartında Devriye tanımlama kaydı bulunamadı."));
  };
  const onError=()=>finish(new Error("NFC etiketi okunamadı. Kartı telefona yaklaştırıp yeniden deneyin."));
  const timer=setTimeout(()=>finish(new Error("NFC okuma zaman aşımına uğradı.")),timeoutMs);
  reader.addEventListener("reading",onReading);
  reader.addEventListener("readingerror",onError);
  try{await reader.scan({signal:controller.signal});}
  catch(error){finish(new Error(error?.name==="NotAllowedError"?"NFC izni reddedildi. Tarayıcı izinlerini kontrol edin.":"NFC başlatılamadı: "+(error?.message||"Bilinmeyen hata")));}
 });
}
