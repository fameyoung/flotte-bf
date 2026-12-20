/* Browser-side packet decoding and sample generation, not a TCP/UDP listener. */
window.FBF_GPS = (() => {
  'use strict';
  const KNOT = 1.852;
  const fail = error => ({ ok: false, error });
  const number = x => (typeof x === 'number' || (typeof x === 'string' && x.trim())) ? Number(x) : NaN;
  const utc = (date, time, order = 'dmy') => {
    if (!/^\d{6}$/.test(date) || !/^\d{6}(?:\.\d+)?$/.test(time)) throw Error('Invalid timestamp');
    const [a,b,c] = date.match(/../g).map(Number), [h,m,s] = time.slice(0,6).match(/../g).map(Number);
    const year = order === 'ymd' ? a : c, day = order === 'ymd' ? c : a;
    const fullYear = (year >= 80 && order === 'dmy' ? 1900 : 2000) + year;
    const d = new Date(Date.UTC(fullYear,b-1,day,h,m,s));
    if (d.getUTCFullYear()!==fullYear || d.getUTCMonth()!==b-1 || d.getUTCDate()!==day || d.getUTCHours()!==h || d.getUTCMinutes()!==m || d.getUTCSeconds()!==s) throw Error('Invalid timestamp');
    return d.toISOString();
  };
  const parseTime = x => {
    if (x == null || x === '') return null;
    const n = number(x);
    return new Date(Number.isFinite(n) ? (Math.abs(n)<1e11?n*1000:n) : String(x).replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/, '$1T$2Z')).toISOString();
  };
  const result = (deviceId, lat, lon, speed = 0, heading = 0, time = null) => {
    [lat,lon,speed,heading] = [lat,lon,speed,heading].map(number);
    if (!['string','number'].includes(typeof deviceId) || !String(deviceId).trim() || ![lat,lon,speed,heading].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 || speed<0 || heading<0 || heading>360) return fail('Invalid position');
    return { ok:true, deviceId:String(deviceId), lat, lon, speed:Math.round(speed*100)/100, heading, time:parseTime(time) };
  };
  const bytes = s => {
    const h = String(s).replace(/\s/g,'');
    if (!/^(?:[\da-f]{2})+$/i.test(h)) throw Error('Invalid hex');
    return Uint8Array.from(h.match(/../g), x=>parseInt(x,16));
  };
  const hex = a => Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
  const checksum = (a,initial,poly) => { let crc=initial; for(const b of a){crc^=b;for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^poly:crc>>>1;} return crc; };
  const crcIBM = a => checksum(a,0,0xa001);
  const crcX25 = a => (~checksum(a,0xffff,0x8408))&0xffff;
  const xor = s => [...s].reduce((a,c)=>a^c.charCodeAt(0),0).toString(16).toUpperCase().padStart(2,'0');
  const coord = (v,h,axis) => {
    if (!/^\d+(?:\.\d+)?$/.test(v) || !(axis==='lat'?/^[NS]$/:/^[EW]$/).test(h)) return NaN;
    const n=Number(v),d=Math.floor(n/100),m=n-d*100;
    return m<60?(d+m/60)*(/[SW]/.test(h)?-1:1):NaN;
  };
  const nmea = s => {
    const m=String(s).trim().match(/^\$([^*]+)\*([0-9a-f]{2})$/i);
    if(!m || xor(m[1])!==m[2].toUpperCase()) return fail('NMEA checksum');
    const a=m[1].split(',');
    if(!/^(GP|GN)RMC$/.test(a[0]) || a[2]!=='A') return fail('Invalid RMC fix');
    return result('NMEA',coord(a[3],a[4],'lat'),coord(a[5],a[6],'lon'),number(a[7]||0)*KNOT,a[8]||0,utc(a[9],a[1]));
  };
  const wialon = s => {
    const a=String(s).trim().split(';'), m=a[0].match(/^#(?:SD|D)#(\d{6})$/);
    if(!m || a.length<10) return fail('Invalid Wialon packet');
    return result('WIALON',coord(a[2],a[3],'lat'),coord(a[4],a[5],'lon'),a[6],a[7],utc(m[1],a[1]));
  };
  const osmand = s => {
    const p=new URLSearchParams(String(s).replace(/^.*?\?/,''));
    const valid=p.get('valid'); if(valid!==null && !['true','1'].includes(valid.toLowerCase())) return fail('Invalid OsmAnd fix');
    const [lat,lon]=p.get('location')?.split(',') ?? [p.get('lat'),p.get('lon')];
    return result(p.get('id')||p.get('deviceid'),lat,lon,number(p.get('speed')??0)*KNOT,p.get('bearing')??p.get('heading')??0,p.get('timestamp'));
  };
  const webhook = s => {
    const x=JSON.parse(s); if(!x || Array.isArray(x)) return fail('Invalid JSON position');
    const fix=result(x.deviceId??x.id,x.lat,x.lon??x.lng,x.speed,x.heading,x.time);
    return fix.ok?{...fix,...(typeof x.ignition==='boolean'?{ignition:x.ignition}:{}),...(Number.isFinite(x.fuel)?{fuel:x.fuel}:{})}:fix;
  };
  const traccar = s => {
    const data=JSON.parse(s),x=Array.isArray(data)?data[0]:data;
    if(!x || x.valid===false) return fail('Invalid Traccar fix');
    const fix=result(x.deviceId,x.latitude,x.longitude,number(x.speed??0)*KNOT,x.course,x.fixTime??x.deviceTime);
    return fix.ok && typeof x.attributes?.ignition==='boolean'?{...fix,ignition:x.attributes.ignition}:fix;
  };
  // Compatibility CSV via an external gateway; not a native Kolonell wire protocol.
  const kolonell = s => {
    const a=String(s).trim().split(',');
    return a.length===5?result(a[0],a[1],a[2],a[3],a[4]):fail('Invalid CSV');
  };
  // Teltonika Codec 8 TCP AVL frame: IMEI is in the preceding connection handshake.
  const teltonika = raw => {
    const a=bytes(raw), v=new DataView(a.buffer);
    if(a.length<45 || v.getUint32(0)!==0) throw Error('Invalid preamble');
    const len=v.getUint32(4), end=8+len;
    if(len<33 || a.length!==end+4 || a[8]!==8) throw Error('Invalid Codec 8 frame');
    if(v.getUint32(end)!==crcIBM(a.subarray(8,end))) throw Error('Codec 8 CRC');
    const count=a[9], records=[]; let pos=10;
    if(!count || a[end-1]!==count) throw Error('Invalid record count');
    for(let i=0;i<count;i++){
      if(pos+30>end-1) throw Error('Truncated AVL record');
      const fix=result('TELTONIKA',v.getInt32(pos+13)/1e7,v.getInt32(pos+9)/1e7,v.getUint16(pos+22),v.getUint16(pos+19),new Date(Number(v.getBigUint64(pos))).toISOString());
      if(!fix.ok) return fix;
      pos+=24; const expected=a[pos+1]; let actual=0; pos+=2;
      for(const size of [1,2,4,8]) {
        if(pos>=end-1) throw Error('Truncated IO');
        const n=a[pos++]; actual+=n;
        if(pos+n*(size+1)>end-1) throw Error('Truncated IO');
        for(let j=0;j<n;j++,pos+=size+1) if(size===1 && a[pos]===239) fix.ignition=Boolean(a[pos+1]);
      }
      if(actual!==expected) throw Error('Invalid IO count');
      records.push(fix);
    }
    if(pos!==end-1) throw Error('Unexpected AVL bytes');
    return {...records[0],records};
  };
  // GT06/Concox short frames: CRC-X25 covers length through serial.
  const gt = raw => {
    const a=bytes(raw),n=a.length;
    if(n<10 || a[0]!==0x78 || a[1]!==0x78 || a[n-2]!==13 || a[n-1]!==10 || a[2]+5!==n) throw Error('Invalid GT06 frame');
    if(crcX25(a.subarray(2,n-4))!==((a[n-4]<<8)|a[n-3])) throw Error('GT06 CRC');
    if(a[3]===1){const imei=hex(a.subarray(4,12));if(a[2]<13 || !/^0\d{15}$/.test(imei)) throw Error('Invalid login');return {ok:true,deviceId:imei.slice(1),lat:null,lon:null,speed:0,heading:0,time:null,packetType:'login'};}
    if(![0x12,0x22].includes(a[3]) || a[2]<30) throw Error('Unsupported GT06 location frame');
    const v=new DataView(a.buffer),flags=v.getUint16(20);
    const latitude=v.getUint32(11)/1800000, longitude=v.getUint32(15)/1800000;
    const part=b=>Array.from(b,x=>String(x).padStart(2,'0')).join('');
    return {...result('GT06',(flags&0x400)?latitude:-latitude,(flags&0x800)?-longitude:longitude,a[19],flags&1023,utc(part(a.subarray(4,7)),part(a.subarray(7,10)),'ymd')),packetType:'location'};
  };
  const tk103 = s => {
    const m=String(s).trim().match(/^\((\d{12})BR00(\d{6})A(\d{4}\.\d+)([NS])(\d{5}\.\d+)([EW])(\d{3}\.\d)(\d{6})(\d{3}\.\d)\)$/);
    if(!m) return fail('Invalid TK103 BR00 fix');
    return result(m[1],coord(m[3],m[4],'lat'),coord(m[5],m[6],'lon'),number(m[7])*KNOT,m[9],utc(m[2],m[8]));
  };
  const pad=(n,w=2)=>String(n).padStart(w,'0');
  const dm=(n,w)=>{const a=Math.round(Math.abs(n)*600000),d=Math.floor(a/600000);return `${pad(d,w)}${(a%600000/10000).toFixed(4).padStart(7,'0')}`;};
  const sampleFix={deviceId:'BF001',lat:12.37,lon:-1.52,speed:45,heading:90,time:'2026-12-13T12:35:19Z'};
  const packet = (id, patch) => {
    const {deviceId,lat,lon,speed,heading,time}={...sampleFix,...patch};
    const instant=new Date(time), iso=instant.toISOString(), [year,month,day]=iso.slice(0,10).split('-'),dmy=day+month+year.slice(2),hms=iso.slice(11,19).replace(/:/g,'');
    const ns=lat<0?'S':'N',ew=lon<0?'W':'E',latDm=dm(lat,2),lonDm=dm(lon,3),knots=(speed/KNOT).toFixed(3);
    switch(id){
      case 'nmea0183': { const body=`GPRMC,${hms},A,${latDm},${ns},${lonDm},${ew},${knots},${heading},${dmy},,,A`;return '$'+body+'*'+xor(body); }
      case 'wialon_ips': return `#SD#${dmy};${hms};${latDm};${ns};${lonDm};${ew};${speed};${heading};300;8`;
      case 'kolonell': return `${deviceId},${lat},${lon},${speed},${heading}`;
      case 'tk103': return `(${/^\d{12}$/.test(deviceId)?deviceId:'027012345678'}BR00${dmy}A${latDm}${ns}${lonDm}${ew}${(speed/KNOT).toFixed(1).padStart(5,'0')}${hms}${heading.toFixed(1).padStart(5,'0')})`;
      case 'osmand': return '?'+new URLSearchParams({id:deviceId,lat,lon,speed:knots,bearing:heading,timestamp:iso});
      case 'webhook_json': return JSON.stringify({deviceId,lat,lon,speed,heading,time:iso});
      case 'traccar': return JSON.stringify({deviceId:/^\d+$/.test(deviceId)?Number(deviceId):1,valid:true,latitude:lat,longitude:lon,speed:Number(knots),course:heading,fixTime:iso});
      case 'teltonika': {
        const a=new Uint8Array(45),v=new DataView(a.buffer);
        v.setUint32(4,33); a[8]=8; a[9]=a[40]=1; v.setBigUint64(10,BigInt(instant.getTime()));
        v.setInt32(19,Math.round(lon*1e7)); v.setInt32(23,Math.round(lat*1e7)); v.setUint16(27,300); v.setUint16(29,heading); a[31]=8; v.setUint16(32,speed);
        v.setUint32(41,crcIBM(a.subarray(8,41))); return hex(a);
      }
      case 'gt06': case 'concox': {
        const a=new Uint8Array(36),v=new DataView(a.buffer); a.set([0x78,0x78,31,0x12,Number(year.slice(2)),Number(month),Number(day),instant.getUTCHours(),instant.getUTCMinutes(),instant.getUTCSeconds(),0xc8]);
        v.setUint32(11,Math.round(Math.abs(lat)*1800000)); v.setUint32(15,Math.round(Math.abs(lon)*1800000)); a[19]=speed; v.setUint16(20,0x1000|(lat>=0?0x400:0)|(lon<0?0x800:0)|heading); v.setUint16(30,1);
        v.setUint16(32,crcX25(a.subarray(2,32))); a.set([13,10],34); return hex(a);
      }
      default: return '';
    }
  };
  const definitions = {
    teltonika:['Teltonika Codec 8','TCP',5027,teltonika],wialon_ips:['Wialon IPS','TCP',20332,wialon],
    kolonell:['Kolonell CSV (gateway / demo)','TCP',5006,kolonell],gt06:['GT06','TCP',5023,gt],tk103:['TK103 BR00','TCP',5001,tk103],
    concox:['Concox GT06','TCP',5023,gt],nmea0183:['NMEA 0183 · RMC','TCP',10110,nmea],osmand:['OsmAnd','HTTP',5055,osmand],
    webhook_json:['Webhook JSON','HTTP',8080,webhook],traccar:['Traccar Position JSON','HTTP',8082,traccar]
  };
  const adapters=Object.freeze(Object.fromEntries(Object.entries(definitions).map(([id,[name,transport,port,decode]])=>[id,Object.freeze({id,name,transport,port,sample:packet(id),decode(raw){try{return decode(raw);}catch(e){return fail(`${name}: ${e.message}`);}}})])));
  return Object.freeze({adapters,decode:(id,raw)=>Object.hasOwn(adapters,id)?adapters[id].decode(raw):fail('Unknown protocol'),sampleFor:(id,fix)=>Object.hasOwn(adapters,id)?packet(id,fix):''});
})();
