/**
 * School Management System - Google Sheets Sync API
 * Stores each top-level record field in its own column.
 * Existing payload-column sheets are migrated automatically on first access.
 */
const CONFIG = Object.freeze({
  SPREADSHEET_ID: '1DfEcSzjSqs0NQ0_EJ90aIi6AgE4fbXLsv92bsnBUBNE',
  STORES: ['teachers','students','subjects','planner','teacherAttendance','studentAttendance','monthlyTests','examResults'],
  META: ['id','createdAt','updatedAt','deleted'],
  MAX_BATCH: 300
});

function doGet(e) {
  const p = (e && e.parameter) || {};
  const callback = String(p.callback || '');
  let result;
  try {
    const action = String(p.action || 'ping').toLowerCase();
    if (action === 'ping') result = {ok:true,service:'SchoolManagementSync',version:2,time:new Date().toISOString()};
    else if (action === 'pull') result = pull_(p);
    else if (action === 'login') result = verifyLogin_(p.username, p.pin);
    else throw new Error('Unsupported GET action. Use ping, pull or login.');
  } catch (err) { result = {ok:false,error:safeMessage_(err)}; }
  const json = JSON.stringify(result);
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$\.]{0,100}$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = parseBody_(e);
    if (String(body.action || '').toLowerCase() !== 'push') throw new Error('Unsupported POST action. Use push.');
    return jsonOutput_(push_(body));
  } catch (err) { return jsonOutput_({ok:false,error:safeMessage_(err)}); }
}

function setupSheets() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  CONFIG.STORES.forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    ensureSchema_(sh);
    sh.setFrozenRows(1);
  });
  setupLoginSheet_();
  return 'Sync sheets and Login sheet are ready. Change the starter username/PIN in the Login sheet.';
}

function ensureSchema_(sh) {
  if (sh.getLastRow() === 0) {
    sh.getRange(1,1,1,CONFIG.META.length).setValues([CONFIG.META]);
    return;
  }
  let headers = sh.getRange(1,1,1,Math.max(sh.getLastColumn(),1)).getValues()[0].map(String);
  if (headers.length === 1 && headers[0] === '') {
    sh.getRange(1,1,1,CONFIG.META.length).setValues([CONFIG.META]);
    return;
  }
  if (headers.indexOf('payload') !== -1) {
    const payloadCol = headers.indexOf('payload');
    const rows = sh.getLastRow() > 1 ? sh.getRange(2,1,sh.getLastRow()-1,headers.length).getValues() : [];
    const payloads = rows.map(function(row){ return parsePayload_(row[payloadCol]); });
    let keys = [];
    payloads.forEach(function(obj){ Object.keys(obj).forEach(function(k){if(CONFIG.META.indexOf(k)===-1 && keys.indexOf(k)===-1)keys.push(k);}); });
    const newHeaders = CONFIG.META.concat(keys);
    if (sh.getMaxColumns() < newHeaders.length) sh.insertColumnsAfter(sh.getMaxColumns(), newHeaders.length-sh.getMaxColumns());
    sh.getRange(1,1,1,newHeaders.length).setValues([newHeaders]);
    if (rows.length) {
      const converted = rows.map(function(row,i){
        const obj = payloads[i], meta = [row[0],row[1],row[2],row[3]];
        return meta.concat(keys.map(function(k){return encodeCell_(obj[k]);}));
      });
      sh.getRange(2,1,converted.length,newHeaders.length).setValues(converted);
    }
    if (sh.getLastColumn() > newHeaders.length) sh.deleteColumns(newHeaders.length+1,sh.getLastColumn()-newHeaders.length);
    headers = newHeaders;
  } else {
    const missingMeta = CONFIG.META.filter(function(h){return headers.indexOf(h)===-1;});
    if (missingMeta.length) throw new Error('Missing required columns in "'+sh.getName()+'": '+missingMeta.join(', '));
  }
}

function getHeaders_(sh) {
  ensureSchema_(sh);
  return sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
}

function pull_(params) {
  const store = validateStore_(params.store);
  const since = String(params.since || '');
  const offset = Math.max(0, Number(params.offset || 0));
  const limit = Math.min(Math.max(Number(params.limit || 300),1),CONFIG.MAX_BATCH);
  const sh = getStoreSheet_(store), headers = getHeaders_(sh), lastRow = sh.getLastRow();
  if (lastRow < 2) return {ok:true,store:store,records:[],offset:0,nextOffset:0,hasMore:false};
  const values = sh.getRange(2,1,lastRow-1,headers.length).getValues();
  const sinceMs = since ? Date.parse(since) : 0;
  if (since && !Number.isFinite(sinceMs)) throw new Error('Invalid since cursor.');
  const rows = values.map(function(row) {
    const obj = {};
    headers.forEach(function(h,i){ if(CONFIG.META.indexOf(h)===-1) obj[h]=decodeCell_(row[i]); });
    const payload = {};
    Object.keys(obj).forEach(function(k){ if(obj[k] !== '' && obj[k] !== null) payload[k]=obj[k]; });
    return {id:String(row[0]),createdAt:toIso_(row[1]),updatedAt:toIso_(row[2]),deleted:row[3]===true || String(row[3]).toLowerCase()==='true',payload:payload};
  }).filter(function(rec){return !since || Date.parse(rec.updatedAt)>sinceMs;})
    .sort(function(a,b){const d=Date.parse(a.updatedAt)-Date.parse(b.updatedAt);return d || a.id.localeCompare(b.id);});
  const records = rows.slice(offset,offset+limit), nextOffset = offset + records.length;
  return {ok:true,store:store,records:records,offset:offset,nextOffset:nextOffset,hasMore:nextOffset<rows.length};
}

function push_(body) {
  const store = validateStore_(body.store), records = body.records;
  if (!Array.isArray(records)) throw new Error('records must be an array.');
  if (records.length > CONFIG.MAX_BATCH) throw new Error('Batch exceeds ' + CONFIG.MAX_BATCH + ' records.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = getStoreSheet_(store), headers = getHeaders_(sh), lastRow = sh.getLastRow(), index = {};
    if (lastRow >= 2) sh.getRange(2,1,lastRow-1,1).getValues().forEach(function(row,i){if(row[0]!==''&&row[0]!=null)index[String(row[0])]=i+2;});
    let inserted=0,updated=0,ignored=0;
    records.forEach(function(rec){
      if(!rec||rec.id==null||String(rec.id).trim()===''){ignored++;return;}
      const payload = rec.payload && typeof rec.payload==='object' ? rec.payload : {};
      const extra = Object.keys(payload).filter(function(k){return CONFIG.META.indexOf(k)===-1 && headers.indexOf(k)===-1;});
      if(extra.length) {
        const oldLen=headers.length, newHeaders=headers.concat(extra);
        if(sh.getMaxColumns()<newHeaders.length)sh.insertColumnsAfter(sh.getMaxColumns(),newHeaders.length-sh.getMaxColumns());
        sh.getRange(1,1,1,newHeaders.length).setValues([newHeaders]); headers=newHeaders;
      }
      const id=String(rec.id), incomingTime=validIso_(rec.updatedAt)||new Date().toISOString(), createdAt=validIso_(rec.createdAt)||incomingTime, deleted=rec.deleted===true;
      const existingRow=index[id]; let existingTime=''; if(existingRow)existingTime=toIso_(sh.getRange(existingRow,3).getValue());
      if(existingRow&&Date.parse(incomingTime)<=Date.parse(existingTime)){ignored++;return;}
      const values=headers.map(function(h){
        if(h==='id')return id;if(h==='createdAt')return createdAt;if(h==='updatedAt')return incomingTime;if(h==='deleted')return deleted;
        return encodeCell_(payload[h]);
      });
      if(existingRow){sh.getRange(existingRow,1,1,headers.length).setValues([values]);updated++;}
      else{sh.appendRow(values);index[id]=sh.getLastRow();inserted++;}
    });
    return {ok:true,store:store,inserted:inserted,updated:updated,ignored:ignored,time:new Date().toISOString()};
  } finally {lock.releaseLock();}
}
/** Creates the single-account login sheet if it does not already exist. */
function setupLoginSheet_() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sh = ss.getSheetByName('Login');
  if (!sh) {
    sh = ss.insertSheet('Login');
    sh.getRange(1,1,2,2).setValues([['Username','PIN'],['admin','1234']]);
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,2).setFontWeight('bold');
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1,1,2,2).setValues([['Username','PIN'],['admin','1234']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Server-side check: only the first account row is used. */
function verifyLogin_(username, pin) {
  const sh = setupLoginSheet_();
  if (sh.getLastRow() < 2) return {ok:false,error:'Login account is not configured in the Login sheet.'};
  const saved = sh.getRange(2,1,1,2).getDisplayValues()[0];
  const userOk = String(username || '').trim() === String(saved[0] || '').trim();
  const pinOk = String(pin || '') === String(saved[1] || '');
  if (!saved[0] || !saved[1] || !userOk || !pinOk) return {ok:false,error:'Incorrect username or PIN.'};
  return {ok:true,message:'Login successful.'};
}

function encodeCell_(value){if(value===undefined||value===null)return '';if(typeof value==='object')return JSON.stringify(value);return value;}
function decodeCell_(value){if(typeof value!=='string')return value;if((value[0]==='{'&&value[value.length-1]==='}')||(value[0]==='['&&value[value.length-1]===']')){try{return JSON.parse(value);}catch(_){}}return value;}
function validateStore_(store){const name=String(store||'');if(CONFIG.STORES.indexOf(name)===-1)throw new Error('Unknown store: '+name);return name;}
function getStoreSheet_(name){const ss=SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);let sh=ss.getSheetByName(name);if(!sh){sh=ss.insertSheet(name);ensureSchema_(sh);}return sh;}
function parseBody_(e){if(!e||!e.postData||!e.postData.contents)throw new Error('Missing POST body.');const type=String(e.postData.type||'').toLowerCase(),raw=e.postData.contents;if(type.indexOf('application/json')!==-1)return JSON.parse(raw);const params=e.parameter||{};if(params.data)return JSON.parse(params.data);return JSON.parse(raw);}
function parsePayload_(value){if(value==null||value==='')return {};if(typeof value==='object')return value;try{return JSON.parse(String(value));}catch(_){return {};}}
function validIso_(value){if(!value)return '';const ms=Date.parse(value);return Number.isFinite(ms)?new Date(ms).toISOString():'';}
function toIso_(value){if(value instanceof Date)return value.toISOString();const parsed=validIso_(value);return parsed||new Date(0).toISOString();}
function safeMessage_(err){return err&&err.message?String(err.message):'Unknown server error.';}
function jsonOutput_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
