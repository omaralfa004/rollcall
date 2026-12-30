// Keeps files, such as chosen videos, in this browser between visits.
let opening;
const open = () => opening ??= new Promise((done, fail) => {
  const request = indexedDB.open('vault-files', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('files');
  request.onsuccess = () => done(request.result);
  request.onerror = () => fail(request.error);
});
async function run(mode, work) {
  const transaction = (await open()).transaction('files', mode);
  const request = work(transaction.objectStore('files'));
  return new Promise((done, fail) => {
    transaction.oncomplete = () => done(request.result);
    transaction.onerror = transaction.onabort = () => fail(transaction.error);
  });
}
export const putFile = (key, file) => run('readwrite', files => files.put(file, key));
export const getFile = key => run('readonly', files => files.get(key));
export const fileKeys = () => run('readonly', files => files.getAllKeys());
export const deleteFile = key => run('readwrite', files => files.delete(key));
