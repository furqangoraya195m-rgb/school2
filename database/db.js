/* IndexedDB data layer. All modules use this single database. */
(function(){
  const DB_NAME = "SchoolManagementDB";
  const DB_VERSION = 1;
  const STORES = ["teachers","students","subjects","planner","teacherAttendance","studentAttendance","monthlyTests","examResults"];
  let dbPromise;
  function openDB(){
    if(dbPromise) return dbPromise;
    dbPromise = new Promise((resolve,reject)=>{
      const req = indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded = e => {
        const db=e.target.result;
        STORES.forEach(name=>{
          if(!db.objectStoreNames.contains(name)){
            const store=db.createObjectStore(name,{keyPath:"id"});
            store.createIndex("updatedAt","updatedAt",{unique:false});
          }
        });
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return dbPromise;
  }
  async function transaction(store,mode,work){
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,mode), objectStore=tx.objectStore(store);
      let result;
      try{result=work(objectStore,resolve,reject);}catch(err){reject(err);}
      tx.oncomplete=()=>resolve(result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  }
  const DB={
    stores:STORES,
    async all(store){const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);});},
    async get(store,id){const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction(store).objectStore(store).get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>rej(r.error);});},
    async save(store,record){
      const now=new Date().toISOString();
      const value={...record,id:record.id||crypto.randomUUID(),createdAt:record.createdAt||now,updatedAt:now,_syncStatus:"pending"};
      const db=await openDB();
      return new Promise((res,rej)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).put(value);tx.oncomplete=()=>res(value);tx.onerror=()=>rej(tx.error);});
    },
    async remove(store,id){const db=await openDB();return new Promise((res,rej)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).delete(id);tx.oncomplete=()=>res(true);tx.onerror=()=>rej(tx.error);});},
    async bulkPut(store,records){const db=await openDB();return new Promise((res,rej)=>{const tx=db.transaction(store,"readwrite"),os=tx.objectStore(store);records.forEach(r=>os.put(r));tx.oncomplete=()=>res(records.length);tx.onerror=()=>rej(tx.error);});},
    async exportAll(){const data={app:"SchoolManagementSystem",version:1,exportedAt:new Date().toISOString(),tables:{}};for(const s of STORES)data.tables[s]=await DB.all(s);return data;},
    async importAll(data){if(!data||!data.tables)throw new Error("Invalid backup file");for(const s of STORES)if(Array.isArray(data.tables[s]))await DB.bulkPut(s,data.tables[s]);},
    async ready(){await openDB();return true;}
  };
  window.SchoolDB=DB;
})();