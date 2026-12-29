import {forward,inverse} from "./vendor/mgrs.esm.js";

export function normalizeMgrs(value){
  return String(value??"").toUpperCase().replace(/[\\s-]/g,"");
}

export function parseMgrs10m(value){
  const compact=normalizeMgrs(value);
  const match=compact.match(/^(\\d{1,2}[C-HJ-NP-X][A-HJ-NP-Z]{2})(\\d{4})(\\d{4})$/);
  if(!match)throw new Error("10 metre hassasiyet için MGRS biçimi geçersiz. Örnek: 35 SMD 2344-2946");
  const canonical=match[1]+match[2]+match[3];
  const bounds=inverse(canonical);
  if(!Array.isArray(bounds)||bounds.length!==4||bounds.some(n=>!Number.isFinite(n)))throw new Error("MGRS karesi çözümlenemedi.");
  return {canonical,zone:match[1],easting:match[2],northing:match[3],bounds};
}

export function positionToMgrs10m(longitude,latitude){
  if(!Number.isFinite(longitude)||!Number.isFinite(latitude))throw new Error("GPS koordinatı geçersiz.");
  return normalizeMgrs(forward([longitude,latitude],4));
}

export function isPositionInsideMgrs10m(value,longitude,latitude){
  const grid=parseMgrs10m(value);
  const current=positionToMgrs10m(longitude,latitude);
  return {inside:current===grid.canonical,expected:grid.canonical,actual:current,bounds:grid.bounds};
}

export function assessGpsForGrid(value,position,maxAccuracyMeters=10){
  if(!position||!Number.isFinite(position.latitude)||!Number.isFinite(position.longitude)||!Number.isFinite(position.accuracy)){
    return {accepted:false,requiresManual:false,reason:"GPS konumu alınamadı."};
  }
  const check=isPositionInsideMgrs10m(value,position.longitude,position.latitude);
  if(!check.inside){
    return {accepted:false,requiresManual:false,reason:"Telefon konumu tanımlı 10 m MGRS karesinin dışında.",...check,accuracy:position.accuracy};
  }
  if(position.accuracy>maxAccuracyMeters){
    return {accepted:false,requiresManual:true,reason:"GPS hata payı 10 m sınırından yüksek. Elle onay gerekli.",...check,accuracy:position.accuracy};
  }
  return {accepted:true,requiresManual:false,reason:"GPS konumu tanımlı MGRS karesi içinde.",...check,accuracy:position.accuracy};
}
