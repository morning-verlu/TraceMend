const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test');
const {execFileSync}=require('node:child_process');
test('offline download exactly corresponds to current sources and excludes third-party samples',()=>{
  execFileSync(process.execPath,['scripts/pack.js']);
  const contents=fs.readFileSync('dist/TraceMend.html','utf8');
  assert.equal(contents,fs.readFileSync('local/TraceMend.html','utf8'));
  assert(!contents.includes('<script src='));
  assert(!contents.includes('const LocalExample='));
  assert(!contents.includes('const LocalBoards='));
});
