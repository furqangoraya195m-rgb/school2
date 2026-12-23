/* Manual Google Sheets sync. No background/automatic sync is performed. */
(function () {
  'use strict';
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwST2LXHSLA0hZkPuCJaokT41rlypbov1i-WA06gqb4vceh9TebSM52GVxH3UkYFw_J/exec';
  const BATCH_SIZE = 300;

  function jsonp(params) {
    return new Promise((resolve, reject) => {
      const callback = 'smsSyncCallback_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
      const script = document.createElement('script');
      const url = new URL(ENDPOINT);
      Object.entries({...params, callback}).forEach(([k, v]) => url.searchParams.set(k, String(v)));
      let timer;
      window[callback] = data => { cleanup(); resolve(data); };
      function cleanup() { clearTimeout(timer); delete window[callback]; script.remove(); }
      script.onerror = () => { cleanup(); reject(new Error('Google Sheets se connection nahi ho saka. Endpoint/deployment check karein.')); };
      timer = setTimeout(() => { cleanup(); reject(new Error('Google Sheets response timeout.')); }, 30000);
      script.src = url.toString();
      document.head.appendChild(script);
    });
  }

  function postBatch(store, records) {
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      const form = document.createElement('form');
      const data = JSON.stringify({action:'push', store, records});
      const frameName = 'smsSyncFrame_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      frame.name = frameName;
      frame.style.display = 'none';
      form.method = 'POST'; form.action = ENDPOINT; form.target = frameName; form.style.display = 'none';
      const field = document.createElement('input'); field.type = 'hidden'; field.name = 'data'; field.value = data;
      form.appendChild(field); document.body.appendChild(frame); document.body.appendChild(form);
      let finished = false;
      const timer = setTimeout(() => finish(new Error('Upload response timeout. Apps Script Executions aur Sheet check karein.')), 45000);
      function finish(err) {
        if (finished) return; finished = true; clearTimeout(timer);
        form.remove(); frame.remove();
        if (err) reject(err); else resolve(records.length);
      }
      frame.addEventListener('load', () => { if (form.dataset.submitted === 'yes') finish(); });
      try { form.dataset.submitted = 'yes'; form.submit(); }
      catch (err) { finish(err); }
    });
  }

  async function authenticate(username, pin) {
    const result = await jsonp({action:'login', username:String(username || ''), pin:String(pin || '')});
    if (!result || !result.ok) throw new Error((result && result.error) || 'Login failed.');
    return true;
  }

  async function uploadAll() {
    await SchoolDB.ready();
    let total = 0;
    for (const store of SchoolDB.stores) {
      const local = await SchoolDB.all(store);
      for (let i = 0; i < local.length; i += BATCH_SIZE) {
        const batch = local.slice(i, i + BATCH_SIZE).map(record => ({
          id: String(record.id), createdAt: record.createdAt || new Date().toISOString(),
          updatedAt: record.updatedAt || record.createdAt || new Date().toISOString(),
          deleted: false, payload: record
        }));
        if (batch.length) total += await postBatch(store, batch);
      }
    }
    return total;
  }

  async function downloadAll() {
    await SchoolDB.ready();
    let total = 0;
    for (const store of SchoolDB.stores) {
      let offset = 0;
      do {
        const result = await jsonp({action:'pull', store, limit:BATCH_SIZE, offset});
        if (!result || !result.ok) throw new Error((result && result.error) || 'Download failed for ' + store);
        const records = result.records || [];
        const active = [], deleted = [];
        records.forEach(rec => {
          if (rec.deleted) deleted.push(String(rec.id));
          else if (rec.payload && typeof rec.payload === 'object') active.push({...rec.payload, id:String(rec.id), createdAt:rec.createdAt || rec.payload.createdAt, updatedAt:rec.updatedAt || rec.payload.updatedAt, _syncStatus:'synced'});
        });
        if (active.length) { await SchoolDB.bulkPut(store, active); total += active.length; }
        for (const id of deleted) await SchoolDB.remove(store, id);
        offset = Number(result.nextOffset || (offset + records.length));
        if (!result.hasMore || records.length === 0) break;
      } while (true);
    }
    return total;
  }

  window.SchoolCloudSync = { authenticate, uploadAll, downloadAll };
})();
